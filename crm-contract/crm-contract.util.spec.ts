import {
	applyContractRowViews,
	buildContractProgressSteps,
	contractStatusColor,
	isClosedStatus,
	isContractFormEditable,
	isContractLocked,
	isContractOverdue,
	isContractTaskDone,
	selectL1TaskClauses,
} from './crm-contract.util';

describe('crm-contract.util', () => {
	it('maps contract status to ion colors', () => {
		expect(contractStatusColor('Draft')).toBe('medium');
		expect(contractStatusColor('Submitted')).toBe('warning');
		expect(contractStatusColor('Approved')).toBe('success');
		expect(contractStatusColor('Signed')).toBe('primary');
		expect(contractStatusColor('Liquidated')).toBe('dark');
		expect(contractStatusColor('Unknown')).toBe('medium');
		expect(contractStatusColor(undefined)).toBe('medium');
	});

	it('detects locked and closed contract statuses', () => {
		expect(isContractLocked('Signed')).toBe(true);
		expect(isContractLocked('Canceled')).toBe(true);
		expect(isContractLocked('Cancelled')).toBe(true);
		expect(isContractLocked('Liquidated')).toBe(true);
		expect(isContractLocked('Draft')).toBe(false);
		expect(isContractFormEditable('Draft')).toBe(true);
		expect(isContractFormEditable('Unapproved')).toBe(true);
		expect(isContractFormEditable('Submitted')).toBe(false);
		expect(isContractFormEditable('Approved')).toBe(false);
		expect(isContractFormEditable('Signed')).toBe(false);
		expect(isClosedStatus('Liquidated')).toBe(true);
		expect(isClosedStatus('Draft')).toBe(false);
	});

	it('flags overdue open contracts', () => {
		const now = new Date('2026-11-28T10:00:00');
		expect(isContractOverdue({ Status: 'Signed', EventDate: '2026-11-20' }, now)).toBe(true);
		expect(isContractOverdue({ Status: 'Signed', EventDate: '2026-12-05' }, now)).toBe(false);
		expect(isContractOverdue({ Status: 'Liquidated', EventDate: '2026-11-20' }, now)).toBe(false);
	});

	it('selects only root IsTask clauses as L1', () => {
		const rows = selectL1TaskClauses([
			{ Id: 1, Name: 'Setup', IsTask: true, IsIncluded: true, IDParent: null, Sort: 20 },
			{ Id: 2, Name: 'Deposit', IsTask: false, IsIncluded: true, IDParent: null, Sort: 10 },
			{ Id: 3, Name: 'Child task', IsTask: true, IsIncluded: true, IDParent: 1, Sort: 1 },
			{ Id: 4, Name: 'Excluded', IsTask: true, IsIncluded: false, IDParent: null, Sort: 5 },
			{ Id: 5, Name: 'First', IsTask: true, IsIncluded: true, IDParent: null, Sort: 10 },
		]);
		expect(rows.map((r) => r.Id)).toEqual([5, 1]);
	});

	it('builds progress from L1 tasks not Status', () => {
		const steps = buildContractProgressSteps([
			{ Id: 1, Code: 'T1', Name: 'Setup', IsTask: true, IsIncluded: true, IDParent: null, Sort: 10, TaskStatus: 'Done' },
			{ Id: 2, Code: 'T2', Name: 'Rehearsal', IsTask: true, IsIncluded: true, IDParent: null, Sort: 20, TaskStatus: 'Open' },
			{ Id: 3, Code: 'Pay', Name: 'Deposit', IsTask: false, IsIncluded: true, IDParent: null, Sort: 15 },
		]);
		expect(steps.map((s) => s.Name)).toEqual(['Setup', 'Rehearsal']);
		expect(steps[0].Done).toBe(true);
		expect(steps[0].Current).toBe(false);
		expect(steps[1].Current).toBe(true);
		expect(steps[1].Done).toBe(false);
	});

	it('marks last task current when all done', () => {
		const steps = buildContractProgressSteps([
			{ Id: 1, Name: 'A', IsTask: true, IsIncluded: true, Sort: 1, TaskStatus: 'Completed' },
			{ Id: 2, Name: 'B', IsTask: true, IsIncluded: true, Sort: 2, TaskProgress: 100 },
		]);
		expect(steps.every((s) => s.Done)).toBe(true);
		expect(steps[1].Current).toBe(true);
		expect(isContractTaskDone({ TaskStatus: 'Finish' })).toBe(true);
	});

	it('applies list row views for customer and task bar', () => {
		const rows: any[] = [
			{
				Id: 9,
				IDContact: 3,
				_L1Tasks: [
					{ Id: 1, Name: 'Setup', IsTask: true, IsIncluded: true, IDParent: null, Sort: 1, TaskStatus: 'Open' },
				],
			},
		];
		applyContractRowViews(rows, { contactById: { 3: { Id: 3, Name: 'Ánh' } } });
		expect(rows[0]._Customer).toBe('Ánh');
		expect(rows[0]._Tasks.length).toBe(1);
		expect(rows[0]._Task.Name).toBe('Setup');
		expect(rows[0]._Task.Current).toBe(true);
	});
});
