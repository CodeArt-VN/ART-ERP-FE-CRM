import { clauseFactParts, isPaymentPercentComplete, paymentPercentSum } from './contract-clause.util';

describe('contract-clause.util', () => {
	it('sums included payment terms only', () => {
		expect(
			paymentPercentSum([
				{ IsPaymentTerm: true, IsIncluded: true, Percent: 30 },
				{ IsPaymentTerm: true, IsIncluded: true, Percent: 20 },
				{ IsPaymentTerm: true, IsIncluded: false, Percent: 50 },
				{ IsPaymentTerm: false, Percent: 10 },
			])
		).toBe(50);
	});

	it('is complete at 100% or when no payment terms', () => {
		expect(isPaymentPercentComplete([])).toBe(true);
		expect(
			isPaymentPercentComplete([
				{ IsPaymentTerm: true, Percent: 30 },
				{ IsPaymentTerm: true, Percent: 70 },
			])
		).toBe(true);
		expect(isPaymentPercentComplete([{ IsPaymentTerm: true, Percent: 40 }])).toBe(false);
	});

	it('flags payment clauses without percent or amount', () => {
		expect(clauseFactParts({ IsPaymentTerm: true, TriggerType: 'OnSign' })?.paymentAmountMissing).toBe(true);
		expect(clauseFactParts({ IsPaymentTerm: true, Percent: 30, TriggerType: 'OnSign' })?.percent).toBe(30);
		expect(clauseFactParts({ IsTask: true, TaskType: 'Task', Duration: 3, DueDate: '2026-12-31T00:00:00' })).toEqual(
			jasmine.objectContaining({ taskTypeKey: 'Task', duration: 3, dueDate: '2026-12-31' })
		);
	});
});
