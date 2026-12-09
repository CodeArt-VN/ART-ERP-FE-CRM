/** Pure helpers for Opp hub document flow (unit-tested). */

export const QUOTE_LOCKED_STATUSES = ['Approved', 'Confirmed', 'Accepted', 'CustomerAccepted'] as const;

/** Opp may create a contract without waiting for quote approval. */
export function canCreateContractFromQuotations(_quotations?: Array<{ Status?: string }> | null): boolean {
	return true;
}

/** Prefer a locked quote for default IDQuotation; otherwise first available. */
export function pickDefaultQuotationForContract<T extends { Status?: string; Id?: number }>(
	quotations: T[] | null | undefined
): T | null {
	const list = quotations || [];
	if (!list.length) return null;
	return list.find((q) => QUOTE_LOCKED_STATUSES.includes((q?.Status || '') as any)) || list[0] || null;
}

/** Opp may create a sale order without waiting for a Signed contract. */
export function canCreateSaleOrderFromContracts(_contracts?: Array<{ Status?: string; Id?: number }> | null): boolean {
	return true;
}

/** Prefer Signed for default IDContract; otherwise first available. */
export function pickDefaultContractForSaleOrder<T extends { Status?: string; Id?: number }>(
	contracts: T[] | null | undefined
): T | null {
	const list = (contracts || []).filter((c) => (c?.Id ?? 0) > 0);
	if (!list.length) return null;
	return list.find((c) => c?.Status === 'Signed') || list[0] || null;
}

export function canCreateQuoteNewVersion(q: { Status?: string } | null | undefined): boolean {
	const st = String(q?.Status || '');
	return ['Approved', 'Confirmed', 'Accepted', 'CustomerAccepted', 'Sent', 'Expired', 'Closed'].includes(st);
}

export function canMarkQuoteSent(q: { Status?: string } | null | undefined): boolean {
	return ['Approved', 'Confirmed', 'Accepted', 'CustomerAccepted'].includes(String(q?.Status || ''));
}

export function canExtendQuoteValidity(q: { Status?: string } | null | undefined): boolean {
	return String(q?.Status || '') === 'Expired';
}

export function pickSignedContract<T extends { Status?: string; Id?: number }>(contracts: T[] | null | undefined): T | null {
	const list = contracts || [];
	return list.find((c) => c?.Status === 'Signed') || null;
}

export function hallBookingNeedsAttention(bookings: Array<{ Status?: string; CancelReason?: string }> | null | undefined): boolean {
	return (bookings || []).some((b) => {
		const st = String(b?.Status || '');
		if (st === 'Unapproved') return true;
		const reason = String(b?.CancelReason || '');
		return /hủy|cancel|overlap|trùng/i.test(reason);
	});
}

export function paymentDueClauses(clauses: Array<{ IsPaymentTerm?: boolean; PaymentStatus?: string; IsIncluded?: boolean }> | null | undefined) {
	return (clauses || []).filter(
		(c) => c?.IsPaymentTerm && c?.IsIncluded !== false && ['Due', 'PartiallyPaid'].includes(String(c.PaymentStatus || ''))
	);
}

export const BANQUET_PHASE_FINALIZED = 'BanquetFinalized';
export const BANQUET_PHASE_ACCEPTED = 'BanquetAccepted';

const TERMINAL_ORDER_STATUSES = new Set(['Done', 'Canceled']);

function isOppBanquetOrder(order: { IDOpportunity?: number } | null | undefined): boolean {
	return (order?.IDOpportunity ?? 0) > 0;
}

export function canShowFinalizeBanquet(order: { Status?: string; IDOpportunity?: number } | null | undefined): boolean {
	if (!isOppBanquetOrder(order)) return false;
	return !TERMINAL_ORDER_STATUSES.has(String(order?.Status || ''));
}

export function canShowAcceptBanquet(order: { Status?: string; IDOpportunity?: number; BanquetPhase?: string } | null | undefined): boolean {
	if (!isOppBanquetOrder(order)) return false;
	if (TERMINAL_ORDER_STATUSES.has(String(order?.Status || ''))) return false;
	return String(order?.BanquetPhase || '') === BANQUET_PHASE_FINALIZED;
}

export function canShowCreateARFromBanquet(order: { Status?: string; IDOpportunity?: number } | null | undefined): boolean {
	if (!isOppBanquetOrder(order)) return false;
	return String(order?.Status || '') === 'Done' || String(order?.Status || '') === 'Closed';
}

export function canShowCloseBanquet(order: { Status?: string; IDOpportunity?: number; BanquetPhase?: string } | null | undefined): boolean {
	if (!isOppBanquetOrder(order)) return false;
	if (TERMINAL_ORDER_STATUSES.has(String(order?.Status || ''))) return false;
	return String(order?.BanquetPhase || '') === BANQUET_PHASE_ACCEPTED;
}

export function clauseDepthMap(rows: Array<{ Id?: number; IDParent?: number | null }>): Map<number, number> {
	const byId = new Map<number, { Id: number; IDParent?: number | null }>();
	for (const r of rows || []) {
		if (r?.Id) byId.set(r.Id, { Id: r.Id, IDParent: r.IDParent });
	}
	const depth = new Map<number, number>();
	const walk = (id: number, seen: Set<number>): number => {
		if (depth.has(id)) return depth.get(id);
		if (seen.has(id)) return 0;
		seen.add(id);
		const row = byId.get(id);
		if (!row?.IDParent || !byId.has(row.IDParent)) {
			depth.set(id, 0);
			return 0;
		}
		const d = walk(row.IDParent, seen) + 1;
		depth.set(id, d);
		return d;
	};
	for (const id of byId.keys()) walk(id, new Set());
	return depth;
}
