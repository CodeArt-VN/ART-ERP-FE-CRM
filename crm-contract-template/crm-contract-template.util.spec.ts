import { publicListRemark, templateHasContent, templateServiceTypeName } from './crm-contract-template.util';

const SERVICE_TYPES = [
	{ Id: 10, Code: 'SVC_WEDDING', Name: 'Tiệc cưới', IDParent: 1, levels: ['Tiệc cưới'] },
	{ Id: 11, Code: 'SVC_WEDDING_STD', Name: 'Cưới tiêu chuẩn', IDParent: 10, levels: ['Tiệc cưới', 'Cưới tiêu chuẩn'] },
	{ Id: 20, Code: 'SVC_CONFERENCE', Name: 'Hội nghị', IDParent: 1 },
];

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

	it('templateServiceTypeName shows the CRMServiceType path for IDServiceType', () => {
		expect(templateServiceTypeName(11, SERVICE_TYPES, 1)).toBe('Tiệc cưới › Cưới tiêu chuẩn');
		expect(templateServiceTypeName('20', SERVICE_TYPES, 1)).toBe('Hội nghị');
	});

	it('templateServiceTypeName is empty for missing or unknown IDServiceType', () => {
		expect(templateServiceTypeName(null, SERVICE_TYPES, 1)).toBe('');
		expect(templateServiceTypeName(999, SERVICE_TYPES, 1)).toBe('');
		expect(templateServiceTypeName(11, [], 1)).toBe('');
	});
});
