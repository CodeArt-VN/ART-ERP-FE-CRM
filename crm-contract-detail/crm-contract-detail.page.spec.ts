import { CrmContractDetailPage } from './crm-contract-detail.page';
import { CONTRACT_ALWAYS_RETURN_PROPS, CONTRACT_CONTACT_LOOKUP_TAKE, statusAfterLifecycleAction } from './crm-contract-detail.util';

describe('CrmContractDetailPage lifecycle actions', () => {
	function pageWith(status: string, id = 5): CrmContractDetailPage {
		const p = Object.create(CrmContractDetailPage.prototype) as CrmContractDetailPage;
		p.item = { Id: id, Status: status };
		p.formGroup = {
			get: () => ({ value: status, setValue: () => undefined, disable: () => undefined }),
			getRawValue: () => ({ Id: id, Status: status }),
		} as any;
		p.pageConfig = { canSubmit: true, canApprove: true, canEdit: true } as any;
		return p;
	}

	it('exposes alwaysReturnProps including Status', () => {
		expect(CONTRACT_ALWAYS_RETURN_PROPS).toContain('Status');
		expect(CONTRACT_CONTACT_LOOKUP_TAKE).toBe(100);
	});

	it('locks the form after submit', () => {
		expect(pageWith('Draft').isLocked).toBe(false);
		expect(pageWith('Unapproved').isLocked).toBe(false);
		expect(pageWith('Submitted').isLocked).toBe(true);
		expect(pageWith('Approved').isLocked).toBe(true);
		expect(pageWith('Signed').isLocked).toBe(true);
	});

	it('reads the inner server message from a 500 save error', () => {
		const page = pageWith('Submitted') as any;
		expect(
			page.saveErrorMessage({
				error: {
					Message: 'An error has occurred.',
					ExceptionMessage: 'Exception has been thrown by the target of an invocation.',
					InnerException: { ExceptionMessage: 'Contract is locked after submit.' },
				},
			}),
		).toBe('Contract is locked after submit.');
	});

	it('1 Submit: Draft/Unapproved only', () => {
		expect(pageWith('Draft').showSubmitApproval).toBe(true);
		expect(pageWith('Unapproved').showSubmitApproval).toBe(true);
		expect(pageWith('Submitted').showSubmitApproval).toBe(false);
		expect(statusAfterLifecycleAction('submit')).toBe('Submitted');
	});

	it('2 Approve / Disapprove', () => {
		expect(pageWith('Submitted').showApproveContract).toBe(true);
		expect(pageWith('Draft').showApproveContract).toBe(false);
		expect(pageWith('Submitted').showDisapproveContract).toBe(true);
		expect(pageWith('Approved').showDisapproveContract).toBe(true);
		expect(pageWith('Draft').showDisapproveContract).toBe(false);
		expect(statusAfterLifecycleAction('approve')).toBe('Approved');
		expect(statusAfterLifecycleAction('disapprove')).toBe('Unapproved');
	});

	it('3 Sign when not yet Signed', () => {
		expect(pageWith('Draft').showSignContract).toBe(true);
		expect(pageWith('Approved').showSignContract).toBe(true);
		expect(pageWith('Signed').showSignContract).toBe(false);
		expect(statusAfterLifecycleAction('sign')).toBe('Signed');
	});

	it('4 Print whenever Id exists', () => {
		expect(pageWith('Draft').showPrint).toBe(true);
		expect(pageWith('Signed').showPrint).toBe(true);
		const noId = pageWith('Draft', 0);
		noId.item = { Id: 0, Status: 'Draft' };
		expect(noId.showPrint).toBe(false);
	});

	it('5 Amendment only when Signed', () => {
		expect(pageWith('Signed').showAmendment).toBe(true);
		expect(pageWith('Approved').showAmendment).toBe(false);
		expect(statusAfterLifecycleAction('amendment', 'Signed')).toBe('Signed');
	});

	it('6 Liquidate only when Signed → Liquidated', () => {
		expect(pageWith('Signed').showLiquidate).toBe(true);
		expect(pageWith('Approved').showLiquidate).toBe(false);
		expect(statusAfterLifecycleAction('liquidate')).toBe('Liquidated');
	});
});
