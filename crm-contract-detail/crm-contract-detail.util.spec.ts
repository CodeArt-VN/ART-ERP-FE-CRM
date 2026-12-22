import {
	CONTRACT_ALWAYS_RETURN_PROPS,
	CONTRACT_CONTACT_LOOKUP_TAKE,
	buildContractProgressSteps,
	buildDocumentPack,
	collectContractOpenIssues,
	contractActionVisibility,
	contractHealthScore,
	publicContractRemark,
	resolveStatusAfterSave,
	statusAfterLifecycleAction,
	triggerLabelKey,
} from './crm-contract-detail.util';

describe('crm-contract-detail.util', () => {
	describe('A — Lifecycle progress + actions', () => {
		it('builds progress steps from contract status', () => {
			const steps = buildContractProgressSteps('Approved');
			expect(steps.map((s) => s.Name)).toEqual(['Draft', 'Submitted', 'Approved', 'Signed', 'Event', 'Closed']);
			expect(steps.find((s) => s.Name === 'Draft')?.Done).toBe(true);
			expect(steps.find((s) => s.Name === 'Submitted')?.Done).toBe(true);
			expect(steps.find((s) => s.Name === 'Approved')?.Current).toBe(true);
			expect(steps.find((s) => s.Name === 'Signed')?.Done).toBe(false);
		});

		it('keeps Draft current when status is missing', () => {
			const steps = buildContractProgressSteps(undefined);
			expect(steps.find((s) => s.Name === 'Draft')?.Current).toBe(true);
			expect(steps.every((s) => s.Name === 'Draft' || !s.Done)).toBe(true);
		});

		it('Submit → progress Current = Submitted (not Draft)', () => {
			const next = statusAfterLifecycleAction('submit', 'Draft');
			expect(next).toBe('Submitted');
			const steps = buildContractProgressSteps(next!);
			expect(steps.find((s) => s.Name === 'Submitted')?.Current).toBe(true);
			expect(steps.find((s) => s.Name === 'Draft')?.Current).toBe(false);
			expect(steps.find((s) => s.Name === 'Draft')?.Done).toBe(true);
		});

		it('Approve → progress Current = Approved', () => {
			const next = statusAfterLifecycleAction('approve', 'Submitted');
			expect(next).toBe('Approved');
			const steps = buildContractProgressSteps(next!);
			expect(steps.find((s) => s.Name === 'Approved')?.Current).toBe(true);
			expect(steps.find((s) => s.Name === 'Submitted')?.Done).toBe(true);
		});

		it('Disapprove → Unapproved; Submit available again; not stuck Draft as only Done', () => {
			const next = statusAfterLifecycleAction('disapprove', 'Submitted');
			expect(next).toBe('Unapproved');
			const vis = contractActionVisibility({ hasId: true, status: next!, canSubmit: true, canApprove: true, canEdit: true });
			expect(vis.showSubmitApproval).toBe(true);
			expect(vis.showApproveContract).toBe(false);
			const steps = buildContractProgressSteps(next!);
			expect(steps.find((s) => s.Name === 'Draft')?.Current).toBe(true);
		});

		it('Sign → progress Current = Signed; Amendment + Liquidate visible', () => {
			const next = statusAfterLifecycleAction('sign', 'Approved');
			expect(next).toBe('Signed');
			const steps = buildContractProgressSteps(next!);
			expect(steps.find((s) => s.Name === 'Signed')?.Current).toBe(true);
			expect(steps.find((s) => s.Name === 'Approved')?.Done).toBe(true);
			const vis = contractActionVisibility({ hasId: true, status: next!, canSubmit: true, canApprove: true, canEdit: true });
			expect(vis.showAmendment).toBe(true);
			expect(vis.showLiquidate).toBe(true);
			expect(vis.showSignContract).toBe(false);
		});

		it('Print keeps Status; showPrint for any saved Id', () => {
			expect(statusAfterLifecycleAction('print', 'Approved')).toBe('Approved');
			expect(statusAfterLifecycleAction('print', 'Signed')).toBe('Signed');
			const vis = contractActionVisibility({ hasId: true, status: 'Draft', canEdit: true });
			expect(vis.showPrint).toBe(true);
			expect(contractActionVisibility({ hasId: false, status: 'Draft' }).showPrint).toBe(false);
		});

		it('Amendment keeps Signed Status on parent; only when Signed + canEdit', () => {
			expect(statusAfterLifecycleAction('amendment', 'Signed')).toBe('Signed');
			const vis = contractActionVisibility({ hasId: true, status: 'Signed', canEdit: true });
			expect(vis.showAmendment).toBe(true);
			expect(contractActionVisibility({ hasId: true, status: 'Approved', canEdit: true }).showAmendment).toBe(false);
		});

		it('Liquidate → Closed/Liquidated progress; chain not Draft', () => {
			const next = statusAfterLifecycleAction('liquidate', 'Signed');
			expect(next).toBe('Liquidated');
			const steps = buildContractProgressSteps(next!);
			expect(steps.find((s) => s.Name === 'Closed')?.Current || steps.find((s) => s.Name === 'Closed')?.Done).toBe(true);
			expect(steps.find((s) => s.Name === 'Draft')?.Current).toBe(false);
			const pack = buildDocumentPack({ contract: { Id: 9, Name: 'HĐ', Status: next! } });
			expect(pack[0].Kind).toBe('Main contract');
			expect(pack[0].Status).toBe('Liquidated');
		});

		it('full happy-path Status chain never resets to Draft mid-flight', () => {
			const chain: Array<{ action: Parameters<typeof statusAfterLifecycleAction>[0]; from: string }> = [
				{ action: 'submit', from: 'Draft' },
				{ action: 'approve', from: 'Submitted' },
				{ action: 'sign', from: 'Approved' },
				{ action: 'print', from: 'Signed' },
				{ action: 'amendment', from: 'Signed' },
				{ action: 'liquidate', from: 'Signed' },
			];
			let status = 'Draft';
			for (const step of chain) {
				expect(status).toBe(step.from);
				status = statusAfterLifecycleAction(step.action, status) || status;
				if (step.action !== 'print' && step.action !== 'amendment') {
					expect(status).not.toBe('Draft');
				}
			}
			expect(status).toBe('Liquidated');
		});
	});

	describe('B — Regression', () => {
		it('alwaysReturnProps includes Status (putCustom/save must not drop it)', () => {
			expect(CONTRACT_ALWAYS_RETURN_PROPS).toContain('Status');
			expect(CONTRACT_ALWAYS_RETURN_PROPS).toEqual(['Id', 'IDBranch', 'Status', 'IDOpportunity', 'IDQuotation', 'RefContractID']);
		});

		it('resolveStatusAfterSave keeps previous Status when payload omits it', () => {
			expect(resolveStatusAfterSave(undefined, 'Approved')).toBe('Approved');
			expect(resolveStatusAfterSave('', 'Signed')).toBe('Signed');
			expect(resolveStatusAfterSave('Submitted', 'Draft')).toBe('Submitted');
			expect(resolveStatusAfterSave(null, null)).toBe('Draft');
		});

		it('contact lookup Take is 100', () => {
			expect(CONTRACT_CONTACT_LOOKUP_TAKE).toBe(100);
		});

		it('issue Name keys are i18n keys (not free-form English sentences for party/plan)', () => {
			const issues = collectContractOpenIssues({
				hasContact: false,
				hasAmount: false,
				clauses: [{ Id: 1, Name: 'Deposit', IsPaymentTerm: true, IsIncluded: true, Percent: 40 }],
			});
			expect(issues.find((i) => i.Code === 'NO_CONTACT')?.Name).toBe('Missing contact');
			expect(issues.find((i) => i.Code === 'NO_AMOUNT')?.Name).toBe('Missing amount');
			expect(issues.find((i) => i.Code === 'PAYMENT_PLAN')?.Name).toBe('Payment plan must total 100%');
			expect(issues.find((i) => i.Code === 'PAYMENT_PLAN')?.Detail).toBe('40%');
		});

		it('maps trigger codes to i18n keys', () => {
			expect(triggerLabelKey('OnSign')).toBe('On sign');
			expect(triggerLabelKey('DueDate')).toBe('Due date');
			expect(triggerLabelKey(null)).toBe('');
		});

		it('intelHealth scores higher when signed and complete', () => {
			const weak = contractHealthScore({ status: 'Draft', hasContact: false, hasAmount: false, clauseCount: 0, paymentOk: false, openIssueCount: 3 });
			const strong = contractHealthScore({ status: 'Signed', hasContact: true, hasAmount: true, clauseCount: 3, paymentOk: true, openIssueCount: 0 });
			expect(strong.score).toBeGreaterThan(weak.score);
			expect(strong.score).toBeGreaterThanOrEqual(80);
			expect(strong.color).toBe('success');
			expect(strong.label).toBe('Healthy');
		});

		it('hides seed / wave remarks from the title', () => {
			expect(publicContractRemark('Wave C seed', 'Hợp đồng CRM')).toBe('Hợp đồng CRM');
			expect(publicContractRemark('TODO fix', 'Hợp đồng CRM')).toBe('Hợp đồng CRM');
			expect(publicContractRemark('', 'Hợp đồng CRM')).toBe('Hợp đồng CRM');
			expect(publicContractRemark('Sảnh: Ruby', 'x')).toBe('Sảnh: Ruby');
		});

		it('builds document pack with parent and amendments', () => {
			const pack = buildDocumentPack({
				contract: { Id: 10, Name: 'Main', Status: 'Signed', RefContractID: 1 },
				parent: { Id: 1, Name: 'Parent', Status: 'Signed' },
				amendments: [{ Id: 11, Name: 'PL 1', Status: 'Draft' }],
			});
			expect(pack.map((p) => p.Kind)).toEqual(['Amendment', 'Parent contract', 'Amendment']);
		});

		it('collects open issues from payment and party gaps', () => {
			const issues = collectContractOpenIssues({
				hasContact: false,
				hasAmount: true,
				clauses: [
					{ Id: 1, Name: 'Deposit', IsPaymentTerm: true, IsIncluded: true, Percent: 40, PaymentStatus: 'Due' },
					{ Id: 2, Name: 'Setup', IsTask: true, IsIncluded: true, IDParent: null },
				],
			});
			expect(issues.some((i) => i.Code === 'NO_CONTACT')).toBe(true);
			expect(issues.some((i) => i.Code === 'PAYMENT_PLAN')).toBe(true);
			expect(issues.some((i) => i.Source === 'payment')).toBe(true);
			expect(issues.some((i) => i.Source === 'task')).toBe(true);
		});
	});
});
