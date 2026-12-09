import {
	buildAllocateLines,
	canShowAllocatePayment,
	hasAllocateLines,
	paymentTermsForAllocate,
	resolveDefaultContractId,
	resolveIncomingPaymentId,
} from './allocate-payment-clauses.util';

describe('allocate-payment-clauses.util', () => {
	it('paymentTermsForAllocate keeps included payment terms only', () => {
		const rows = [
			{ Id: 1, IsPaymentTerm: true, IsIncluded: true },
			{ Id: 2, IsPaymentTerm: false },
			{ Id: 3, IsPaymentTerm: true, IsIncluded: false },
		];
		expect(paymentTermsForAllocate(rows).map((r) => r.Id)).toEqual([1]);
	});

	it('buildAllocateLines skips zero or invalid amounts', () => {
		const terms = [{ Id: 10, Name: 'Deposit' }, { Id: 11, Name: 'Final' }];
		const lines = buildAllocateLines(terms, { 10: 100, 11: 0, 12: 50 });
		expect(lines).toEqual([{ IDContractClause: 10, Amount: 100, Name: 'Deposit' }]);
		expect(hasAllocateLines(lines)).toBe(true);
		expect(hasAllocateLines([])).toBe(false);
	});

	it('resolveIncomingPaymentId uses IDIncomingPayment only', () => {
		expect(resolveIncomingPaymentId({ IDIncomingPayment: 5, Id: 99 })).toBe(5);
		expect(resolveIncomingPaymentId({ Id: 99 })).toBe(0);
	});

	it('resolveDefaultContractId prefers payment link then single signed contract', () => {
		expect(resolveDefaultContractId({ IDContract: 7 }, [{ Id: 1, Status: 'Signed' }])).toBe(7);
		expect(resolveDefaultContractId({}, [{ Id: 1, Status: 'Signed' }])).toBe(1);
		expect(
			resolveDefaultContractId(
				{},
				[
					{ Id: 1, Status: 'Signed' },
					{ Id: 2, Status: 'Signed' },
				]
			)
		).toBe(0);
	});

	it('canShowAllocatePayment requires incoming payment id and signed contract', () => {
		expect(canShowAllocatePayment({ IDIncomingPayment: 1 }, [{ Id: 2, Status: 'Signed' }])).toBe(true);
		expect(canShowAllocatePayment({ IDIncomingPayment: 0 }, [{ Id: 2, Status: 'Signed' }])).toBe(false);
		expect(canShowAllocatePayment({ IDIncomingPayment: 1 }, [{ Id: 2, Status: 'Draft' }])).toBe(false);
	});
});