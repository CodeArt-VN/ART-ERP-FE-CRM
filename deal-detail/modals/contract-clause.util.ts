/** Pure helpers for contract clause payment % UI (unit-tested). */

export type ClausePaymentLine = {
	IsPaymentTerm?: boolean;
	IsIncluded?: boolean;
	Percent?: number | null;
};

export function paymentPercentSum(lines: ClausePaymentLine[]): number {
	if (!lines?.length) return 0;
	let sum = 0;
	for (const line of lines) {
		if (!line?.IsPaymentTerm) continue;
		if (line.IsIncluded === false) continue;
		const p = Number(line.Percent);
		if (!Number.isFinite(p)) continue;
		sum += p;
	}
	return Math.round(sum * 100) / 100;
}

export function isPaymentPercentComplete(lines: ClausePaymentLine[]): boolean {
	const terms = (lines || []).filter((l) => l?.IsPaymentTerm && l.IsIncluded !== false);
	if (terms.length === 0) return true; // no payment terms → allow
	return Math.abs(paymentPercentSum(lines) - 100) < 0.01;
}

export const CONTRACT_TRIGGER_TYPES = [
	{ Code: 'OnSign', Name: 'On sign' },
	{ Code: 'OnPMDone', Name: 'On PM done' },
	{ Code: 'OnBanquetClose', Name: 'On banquet close' },
	{ Code: 'DueDate', Name: 'Due date' },
];
