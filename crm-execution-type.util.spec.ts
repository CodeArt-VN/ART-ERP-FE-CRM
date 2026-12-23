import {
	companyBranchTreeConfig,
	companyIdOfBranch,
	executionTypeOptions,
	executingUnitBranchTreeConfig,
	executingUnitsUnderCompany,
	findRootClause,
	isMilestoneTask,
	taskTypeFromMilestone,
	workClassificationRows,
} from './crm-execution-type.util';

const types = [
	{ Id: 1, IDParent: null, Code: 'ExecutionOrderType', Name: 'Execution order type', Sort: 1 },
	{ Id: 2, IDParent: 1, Code: 'BEO', Name: 'BEO', Sort: 1 },
	{ Id: 3, IDParent: 1, Code: 'WorkOrder', Name: 'Work Order', Sort: 2 },
	{ Id: 4, IDParent: 2, Code: 'KITCHEN', Name: 'KITCHEN', Sort: 1 },
	{ Id: 5, IDParent: 2, Code: 'Hall', Name: 'Hall', Sort: 2 },
];

describe('crm-execution-type.util', () => {
	it('uses order types at root and BEO children from level 2', () => {
		expect(executionTypeOptions(types, [], null).map((row) => row.Code)).toEqual(['BEO', 'WorkOrder']);
		const clauses = [{ Id: 10, IDParent: null, IDExecutionType: 2 }];
		expect(executionTypeOptions(types, clauses, 10).map((row) => row.Code)).toEqual(['KITCHEN', 'Hall']);
	});

	it('uses order types when the parent heading has no order type', () => {
		const clauses = [{ Id: 4, IDParent: null, IDExecutionType: null }];
		expect(executionTypeOptions(types, clauses, 4).map((row) => row.Code)).toEqual(['BEO', 'WorkOrder']);
	});

	it('walks to the root clause', () => {
		const clauses = [
			{ Id: 10, IDParent: null, IDExecutionType: 2 },
			{ Id: 11, IDParent: 10, IDExecutionType: 4 },
		];
		expect(findRootClause(clauses, 11)?.Id).toBe(10);
	});

	it('lists work classifications under order types', () => {
		expect(workClassificationRows(types).map((row) => row.Name)).toEqual(['KITCHEN', 'Hall']);
		expect(workClassificationRows(types).map((row) => row.OrderTypeId)).toEqual([2, 2]);
		expect(workClassificationRows(types).map((row) => row.OrderTypeName)).toEqual(['BEO', 'BEO']);
	});

	it('maps milestone checkbox to TaskType', () => {
		expect(taskTypeFromMilestone(true)).toBe('Milestone');
		expect(taskTypeFromMilestone(false)).toBe('Task');
		expect(isMilestoneTask('Task')).toBe(false);
		expect(isMilestoneTask('Milestone')).toBe(true);
	});

	it('finds company and executing units under it', () => {
		const branches = [
			{ Id: 2, Type: 'Company', IDParent: 1, Name: 'Alpha' },
			{ Id: 4, Type: 'Branch', IDParent: 2, Name: 'HCM' },
			{ Id: 20, Type: 'Department', IDParent: 4, Name: 'Kitchen' },
			{ Id: 24, Type: 'OfficeCenter', IDParent: 4, Name: 'Cafe' },
		];
		expect(companyIdOfBranch(branches, 20)).toBe(2);
		expect(executingUnitsUnderCompany(branches, 2).map((row) => row.Id)).toEqual([24, 20]);
	});

	it('builds branch tree configs for company and executing units', () => {
		expect(companyBranchTreeConfig(20)).toEqual({
			showingType: 'Company',
			selectedBranch: 20,
			showingMode: 'showAll',
		});
		expect(executingUnitBranchTreeConfig(2)).toEqual({
			selectedBranch: 2,
			showingMode: 'showSelectedAndChildren',
			showingType: '[Department,OfficeCenter]',
		});
	});
});
