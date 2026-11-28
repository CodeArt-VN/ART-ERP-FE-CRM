/** Meridian-inspired list buckets — banquet ERP statuses, not Legaltech deal rooms. */
export type ContractListBucket = 'all' | 'draft' | 'review' | 'signed' | 'dueSoon' | 'closed';

export type ContractListRow = {
	Status?: string;
	EventDate?: string | Date | null;
	EndDate?: string | Date | null;
};

export function contractStatusColor(status?: string): string {
	switch (status) {
		case 'Draft':
		case 'New':
		case 'Unapproved':
			return 'medium';
		case 'Submitted':
			return 'warning';
		case 'Approved':
			return 'success';
		case 'Signed':
			return 'primary';
		case 'Liquidated':
		case 'Canceled':
		case 'Cancelled':
			return 'dark';
		default:
			return 'medium';
	}
}

export function isContractLocked(status?: string): boolean {
	const s = String(status || '');
	return s === 'Signed' || s === 'Canceled' || s === 'Cancelled' || s === 'Liquidated';
}

export function normalizeContractStatus(status?: string): string {
	return String(status || 'Draft').trim() || 'Draft';
}

export function isReviewStatus(status?: string): boolean {
	const s = normalizeContractStatus(status);
	return s === 'Submitted' || s === 'Approved';
}

export function isClosedStatus(status?: string): boolean {
	const s = normalizeContractStatus(status);
	return s === 'Liquidated' || s === 'Canceled' || s === 'Cancelled';
}

/** Event within next `withinDays` (inclusive) and not yet past end of that window. */
export function isEventDueSoon(eventDate?: string | Date | null, withinDays = 14, now = new Date()): boolean {
	if (!eventDate) return false;
	const d = new Date(eventDate);
	if (Number.isNaN(d.getTime())) return false;
	const start = new Date(now);
	start.setHours(0, 0, 0, 0);
	const end = new Date(start);
	end.setDate(end.getDate() + withinDays);
	end.setHours(23, 59, 59, 999);
	return d >= start && d <= end;
}

export function contractMatchesBucket(row: ContractListRow, bucket: ContractListBucket, withinDays = 14, now = new Date()): boolean {
	if (bucket === 'all') return true;
	const st = normalizeContractStatus(row?.Status);
	if (bucket === 'draft') return st === 'Draft' || st === 'New' || st === 'Unapproved';
	if (bucket === 'review') return isReviewStatus(st);
	if (bucket === 'signed') return st === 'Signed';
	if (bucket === 'closed') return isClosedStatus(st);
	if (bucket === 'dueSoon') return isEventDueSoon(row?.EventDate, withinDays, now) && !isClosedStatus(st);
	return true;
}

export type ContractBucketCounts = Record<ContractListBucket, number>;

export function countContractBuckets(rows: ContractListRow[] | null | undefined, withinDays = 14, now = new Date()): ContractBucketCounts {
	const list = Array.isArray(rows) ? rows : [];
	const counts: ContractBucketCounts = { all: list.length, draft: 0, review: 0, signed: 0, dueSoon: 0, closed: 0 };
	for (const row of list) {
		if (contractMatchesBucket(row, 'draft', withinDays, now)) counts.draft++;
		if (contractMatchesBucket(row, 'review', withinDays, now)) counts.review++;
		if (contractMatchesBucket(row, 'signed', withinDays, now)) counts.signed++;
		if (contractMatchesBucket(row, 'dueSoon', withinDays, now)) counts.dueSoon++;
		if (contractMatchesBucket(row, 'closed', withinDays, now)) counts.closed++;
	}
	return counts;
}

/** Status filter for GenCode list query when bucket maps 1:1; null = clear / client-only. */
export function statusFilterForBucket(bucket: ContractListBucket): string | null {
	if (bucket === 'draft') return 'Draft';
	if (bucket === 'signed') return 'Signed';
	if (bucket === 'review') return 'Submitted'; // approximate; Approved still via client filter
	return null;
}
