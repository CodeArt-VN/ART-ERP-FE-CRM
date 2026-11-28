import { publicListRemark, templateHasContent } from './crm-contract-template.util';

describe('crm-contract-template.util', () => {
	it('returns true when ContentOfContract has text', () => {
		expect(templateHasContent({ ContentOfContract: '  hello  ' })).toBe(true);
	});

	it('returns false for empty, whitespace, or missing content', () => {
		expect(templateHasContent({ ContentOfContract: '' })).toBe(false);
		expect(templateHasContent({ ContentOfContract: '   ' })).toBe(false);
		expect(templateHasContent({})).toBe(false);
		expect(templateHasContent(null)).toBe(false);
	});

	it('publicListRemark hides Wave C seed', () => {
		expect(publicListRemark('Wave C seed')).toBe('');
		expect(publicListRemark('Standard wedding')).toBe('Standard wedding');
	});
});
