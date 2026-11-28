import {
	CRM_CONTRACT_TEMPLATE_TOKENS,
	defaultTemplateSegment,
	filterClauses,
	publicTemplateRemark,
} from './crm-contract-template-detail.util';

describe('crm-contract-template-detail.util', () => {
	it('tokens have unique Code and Quill Group/SubGroup', () => {
		const codes = CRM_CONTRACT_TEMPLATE_TOKENS.map((t) => t.Code);
		expect(new Set(codes).size).toBe(codes.length);
		CRM_CONTRACT_TEMPLATE_TOKENS.forEach((t) => {
			expect(t.Code.trim()).toBeTruthy();
			expect(t.Name.trim()).toBeTruthy();
			expect(t.Group.trim()).toBeTruthy();
			expect(t.SubGroup.trim()).toBeTruthy();
		});
	});

	it('covers Party Banquet Payment groups for CLM sidebar', () => {
		const groups = new Set(CRM_CONTRACT_TEMPLATE_TOKENS.map((t) => t.Group));
		expect(groups.has('Party')).toBe(true);
		expect(groups.has('Banquet')).toBe(true);
		expect(groups.has('Payment')).toBe(true);
	});

	it('publicTemplateRemark hides Wave C seed', () => {
		expect(publicTemplateRemark('Wave C seed', 'CRM contract templates')).toBe('CRM contract templates');
		expect(publicTemplateRemark('Standard wedding', null)).toBe('Standard wedding');
		expect(publicTemplateRemark('', 'Fallback')).toBe('Fallback');
	});

	it('filterClauses matches name and clause no', () => {
		const rows = [
			{ Id: 1, Name: 'Deposit', ClauseNo: '1.1' },
			{ Id: 2, Name: 'Cancellation', ClauseNo: '2' },
		];
		expect(filterClauses(rows, 'dep').map((r) => r.Id)).toEqual([1]);
		expect(filterClauses(rows, '2').map((r) => r.Id)).toEqual([2]);
		expect(filterClauses(rows, '').length).toBe(2);
		expect(filterClauses(null, 'x')).toEqual([]);
	});

	it('defaultTemplateSegment is author-first when Id exists', () => {
		expect(defaultTemplateSegment(true)).toBe('s1');
		expect(defaultTemplateSegment(false)).toBe('s3');
	});
});
