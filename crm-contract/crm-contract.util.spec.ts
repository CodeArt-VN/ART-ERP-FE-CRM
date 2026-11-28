import {
	contractMatchesBucket,
	contractStatusColor,
	countContractBuckets,
	isContractLocked,
	isEventDueSoon,
	statusFilterForBucket,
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

	it('detects locked contract statuses', () => {
		expect(isContractLocked('Signed')).toBe(true);
		expect(isContractLocked('Canceled')).toBe(true);
		expect(isContractLocked('Cancelled')).toBe(true);
		expect(isContractLocked('Liquidated')).toBe(true);
		expect(isContractLocked('Draft')).toBe(false);
		expect(isContractLocked(undefined)).toBe(false);
	});

	it('flags event due soon within window', () => {
		const now = new Date('2026-11-28T10:00:00');
		expect(isEventDueSoon('2026-12-05', 14, now)).toBe(true);
		expect(isEventDueSoon('2026-11-20', 14, now)).toBe(false);
		expect(isEventDueSoon(null, 14, now)).toBe(false);
	});

	it('counts list buckets', () => {
		const now = new Date('2026-11-28T10:00:00');
		const rows = [
			{ Status: 'Draft', EventDate: null },
			{ Status: 'Submitted', EventDate: '2026-12-01' },
			{ Status: 'Signed', EventDate: '2026-12-05' },
			{ Status: 'Liquidated', EventDate: '2026-10-01' },
		];
		const c = countContractBuckets(rows, 14, now);
		expect(c.all).toBe(4);
		expect(c.draft).toBe(1);
		expect(c.review).toBe(1);
		expect(c.signed).toBe(1);
		expect(c.closed).toBe(1);
		expect(c.dueSoon).toBe(2);
		expect(contractMatchesBucket(rows[2], 'dueSoon', 14, now)).toBe(true);
	});

	it('maps bucket to status filter', () => {
		expect(statusFilterForBucket('draft')).toBe('Draft');
		expect(statusFilterForBucket('signed')).toBe('Signed');
		expect(statusFilterForBucket('all')).toBeNull();
		expect(statusFilterForBucket('dueSoon')).toBeNull();
	});
});
