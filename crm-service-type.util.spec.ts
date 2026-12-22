import {
	crmServiceTypeDisplayName,
	crmServiceTypeLeaves,
	crmServiceTypePickerOptions,
	crmServiceTypeTreeOptions,
	findCrmServiceTypeById,
	normalizeTypeId,
	partitionCrmServiceTypeTree,
} from './crm-service-type.util';

describe('crm-service-type.util', () => {
	const rootId = 1;
	const l1Personal = { Id: 10, IDParent: rootId, Code: 'SVC_L1_PERSONAL', Name: 'Cá nhân' };
	const wedding = { Id: 101, IDParent: 10, Code: 'SVC_WEDDING', Name: 'Tiệc cưới' };
	const personalKhac = { Id: 102, IDParent: 10, Code: 'SVC_PERSONAL_OTHER', Name: 'Khác' };
	const l1Corp = { Id: 20, IDParent: rootId, Code: 'SVC_L1_CORPORATE', Name: 'Doanh nghiệp' };
	const corpKhac = { Id: 202, IDParent: 20, Code: 'SVC_CORP_OTHER', Name: 'Khác' };

	const flatTree = [l1Personal, wedding, personalKhac, l1Corp, corpKhac];

	describe('normalizeTypeId', () => {
		it('coerces string ids for lookup', () => {
			expect(normalizeTypeId('101')).toBe(101);
			expect(findCrmServiceTypeById('101', flatTree)?.Code).toBe('SVC_WEDDING');
		});
	});

	describe('crmServiceTypeLeaves', () => {
		it('keeps only nodes that are not parents of another row', () => {
			const leaves = crmServiceTypeLeaves(flatTree);
			expect(leaves.map((l) => l.Id).sort()).toEqual([101, 102, 202]);
		});

		it('treats legacy flat children (only one level) as leaves', () => {
			const legacy = [
				{ Id: 10, IDParent: rootId, Name: 'Wedding', Code: 'SVC_WEDDING' },
				{ Id: 11, IDParent: rootId, Name: 'Walk-in', Code: 'SVC_WALKIN' },
			];
			expect(crmServiceTypeLeaves(legacy).map((l) => l.Id)).toEqual([10, 11]);
		});
	});

	describe('crmServiceTypeTreeOptions', () => {
		it('keeps L1 + leaf rows and disables parents only', () => {
			const tree = crmServiceTypeTreeOptions(flatTree);
			expect(tree.length).toBe(5);
			expect(tree.find((t) => t.Id === 10)?.disabled).toBe(true);
			expect(tree.find((t) => t.Id === 101)?.disabled).toBe(false);
			expect(tree.find((t) => t.Id === 102)?.Name).toBe('Khác');
		});
	});

	describe('crmServiceTypePickerOptions', () => {
		it('prefixes parent name for duplicate Khác labels', () => {
			const leaves = crmServiceTypeLeaves(flatTree);
			const options = crmServiceTypePickerOptions(leaves, flatTree, rootId);
			const khac = options.filter((o) => (o.Name || '').includes('Khác'));
			expect(khac.length).toBe(2);
			expect(khac.map((o) => o.Name).sort()).toEqual(['Cá nhân › Khác', 'Doanh nghiệp › Khác']);
		});

		it('uses buildFlatTree levels when present', () => {
			const leaf = { ...wedding, levels: ['Cá nhân'], Name: 'Tiệc cưới' };
			expect(crmServiceTypeDisplayName(leaf)).toBe('Cá nhân › Tiệc cưới');
		});

		it('drops the CRM Service Type root from buildFlatTree levels', () => {
			const leaf = { ...personalKhac, levels: ['CRM Service Type', 'Tiệc cá nhân'], Name: 'Khác' };
			expect(crmServiceTypeDisplayName(leaf)).toBe('Tiệc cá nhân › Khác');
		});

		it('keeps only the last two path segments', () => {
			const leaf = { ...personalKhac, levels: ['CRM Service Type', 'Nhóm', 'Tiệc cá nhân'], Name: 'Khác' };
			expect(crmServiceTypeDisplayName(leaf)).toBe('Tiệc cá nhân › Khác');
		});

		it('drops the CRMServiceType code-style root label', () => {
			const leaf = { ...personalKhac, levels: ['CRMServiceType', 'Tiệc cá nhân'], Name: 'Khác' };
			expect(crmServiceTypeDisplayName(leaf)).toBe('Tiệc cá nhân › Khác');
		});
	});

	describe('partitionCrmServiceTypeTree', () => {
		it('returns treeOptions for ng-select and flat pickerOptions for filters', () => {
			const { leaves, pickerOptions, treeOptions } = partitionCrmServiceTypeTree(flatTree, rootId);
			expect(pickerOptions.length).toBe(leaves.length);
			expect(treeOptions.length).toBe(flatTree.length);
			expect(treeOptions.find((o) => o.Id === 10)?.disabled).toBe(true);
			expect(pickerOptions.find((o) => o.Id === 101)?.Name).toContain('Tiệc cưới');
		});
	});
});
