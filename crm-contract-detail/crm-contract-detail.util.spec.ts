import {
	buildContractProgressSteps,
	buildDocumentPack,
	collectContractOpenIssues,
	contractHealthScore,
	publicContractRemark,
	triggerLabelKey,
} from './crm-contract-detail.util';

describe('crm-contract-detail.util', () => {
	it('builds progress steps from L1 IsTask clauses', () => {
		const steps = buildContractProgressSteps([
			{ Id: 1, Name: 'Setup', IsTask: true, IsIncluded: true, IDParent: null, Sort: 10, TaskStatus: 'Done' },
			{ Id: 2, Name: 'Deposit', IsTask: false, IsIncluded: true, IDParent: null, Sort: 20 },
			{ Id: 3, Name: 'Rehearsal', IsTask: true, IsIncluded: true, IDParent: null, Sort: 30, TaskStatus: 'Open' },
		]);
		expect(steps.map((s) => s.Name)).toEqual(['Setup', 'Rehearsal']);
		expect(steps.find((s) => s.Name === 'Setup')?.Done).toBe(true);
		expect(steps.find((s) => s.Name === 'Rehearsal')?.Current).toBe(true);
	});

	it('returns empty progress when there are no L1 tasks', () => {
		expect(buildContractProgressSteps([{ Id: 1, Name: 'Pay', IsTask: false, IsIncluded: true, IDParent: null }])).toEqual([]);
		expect(buildContractProgressSteps([])).toEqual([]);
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

	it('scores health higher when signed and complete', () => {
		const weak = contractHealthScore({ status: 'Draft', hasContact: false, hasAmount: false, clauseCount: 0, paymentOk: false, openIssueCount: 3 });
		const strong = contractHealthScore({ status: 'Signed', hasContact: true, hasAmount: true, clauseCount: 3, paymentOk: true, openIssueCount: 0 });
		expect(strong.score).toBeGreaterThan(weak.score);
		expect(strong.score).toBeGreaterThanOrEqual(80);
		expect(strong.color).toBe('success');
	});

	it('payment plan issue uses an i18n key plus numeric detail (no raw English sentence)', () => {
		const issues = collectContractOpenIssues({
			hasContact: true,
			hasAmount: true,
			clauses: [{ Id: 1, Name: 'Deposit', IsPaymentTerm: true, IsIncluded: true, Percent: 40 }],
		});
		const plan = issues.find((i) => i.Code === 'PAYMENT_PLAN');
		expect(plan?.Name).toBe('Payment plan must total 100%');
		expect(plan?.Detail).toBe('40%');
	});

	it('maps trigger codes to i18n keys', () => {
		expect(triggerLabelKey('OnSign')).toBe('On sign');
		expect(triggerLabelKey('DueDate')).toBe('Due date');
		expect(triggerLabelKey(null)).toBe('');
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
		expect(pack.map((p) => p.Kind)).toEqual(['Main contract', 'Parent contract', 'Amendment']);
	});
});
