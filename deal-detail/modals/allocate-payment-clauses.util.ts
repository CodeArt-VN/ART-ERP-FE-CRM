/** Pure helpers for incoming payment → contract clause allocation (unit-tested). */

export type AllocateClauseRow = {
	Id?: number;
	Name?: string;
	ClauseNo?: string;
	IsPaymentTerm?: boolean;
	IsIncluded?: boolean;
	Percent?: number | null;
	PaymentStatus?: string;
};

export type AllocateLineInput = {
	IDContractClause: number;
	Amount: number;
	Name?: string;
	IDSaleOrder?: number;
	IDInvoice?: number;
};

export function paymentTermsForAllocate(clauses: AllocateClauseRow[] | null | undefined): AllocateClauseRow[] {
	return (clauses || []).filter((c) => c?.IsPaymentTerm && c.IsIncluded !== false && Number(c?.Id) > 0);
}

export function buildAllocateLines(
	terms: AllocateClauseRow[],
	amountByClauseId: Record<number, number | string | null | undefined>
): AllocateLineInput[] {
	const lines: AllocateLineInput[] = [];
	for (const t of terms) {
		const id = Number(t.Id);
		const amount = Number(amountByClauseId[id]);
		if (!Number.isFinite(amount) || amount <= 0) continue;
		lines.push({
			IDContractClause: id,
			Amount: amount,
			Name: t.Name || t.ClauseNo,
		});
	}
	return lines;
}

export function hasAllocateLines(lines: AllocateLineInput[]): boolean {
	return (lines || []).some((l) => Number(l.Amount) > 0);
}

export function resolveIncomingPaymentId(payment: { IDIncomingPayment?: number; Id?: number } | null | undefined): number {
	const id = Number(payment?.IDIncomingPayment);
	return Number.isFinite(id) && id > 0 ? id : 0;
}

export function resolveDefaultContractId(
	payment: { IDContract?: number } | null | undefined,
	contracts: Array<{ Id?: number; Status?: string }> | null | undefined
): number {
	const fromPayment = Number(payment?.IDContract);
	if (Number.isFinite(fromPayment) && fromPayment > 0) return fromPayment;
	const signed = (contracts || []).filter((c) => c?.Status === 'Signed' && Number(c?.Id) > 0);
	if (signed.length === 1) return Number(signed[0].Id);
	return 0;
}

export function canShowAllocatePayment(
	payment: { IDIncomingPayment?: number } | null | undefined,
	contracts: Array<{ Id?: number; Status?: string }> | null | undefined
): boolean {
	if (resolveIncomingPaymentId(payment) <= 0) return false;
	return (contracts || []).some((c) => c?.Status === 'Signed' && Number(c?.Id) > 0);
}