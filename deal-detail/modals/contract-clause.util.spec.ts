import { isPaymentPercentComplete, paymentPercentSum } from './contract-clause.util';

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
});
