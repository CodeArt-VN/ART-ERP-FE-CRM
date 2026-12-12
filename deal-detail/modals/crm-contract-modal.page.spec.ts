import { CrmContractModalPage } from './crm-contract-modal.page';

describe('CrmContractModalPage', () => {
	function pageWith(status: string, id = 5): CrmContractModalPage {
		const p = Object.create(CrmContractModalPage.prototype) as CrmContractModalPage;
		p.item = { Id: id, Status: status };
		p.canSubmit = true;
		p.canApprove = true;
		p.canEdit = true;
		p.formGroup = { get: () => ({ value: status }), getRawValue: () => ({ Id: id, Status: status }) } as any;
		p.pageConfig = { canSubmit: true, canApprove: true } as any;
		return p;
	}

	it('showSignContract when editable and not Signed', () => {
		expect(pageWith('Draft').showSignContract).toBe(true);
		expect(pageWith('Approved').showSignContract).toBe(true);
		const signed = pageWith('Signed');
		expect(signed.showSignContract).toBe(false);
	});

	it('showSubmitApproval for Draft/Unapproved only', () => {
		expect(pageWith('Draft').showSubmitApproval).toBe(true);
		expect(pageWith('Unapproved').showSubmitApproval).toBe(true);
		expect(pageWith('Submitted').showSubmitApproval).toBe(false);
	});

	it('showApproveContract only when Submitted', () => {
		expect(pageWith('Submitted').showApproveContract).toBe(true);
		expect(pageWith('Draft').showApproveContract).toBe(false);
	});

	it('showDisapproveContract for Submitted or Approved', () => {
		expect(pageWith('Submitted').showDisapproveContract).toBe(true);
		expect(pageWith('Approved').showDisapproveContract).toBe(true);
		expect(pageWith('Draft').showDisapproveContract).toBe(false);
	});
});