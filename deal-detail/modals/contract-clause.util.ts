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

export const CLAUSE_TASK_TYPES = [
	{ Code: 'Task', Name: 'Task' },
	{ Code: 'Milestone', Name: 'Milestone' },
];

export function clauseDateOnly(value: unknown): string | null {
	if (value == null || value === '') return null;
	const text = String(value);
	return text.length >= 10 ? text.slice(0, 10) : text;
}

export function clauseNumberOrNull(value: unknown): number | null {
	if (value === null || value === undefined || value === '') return null;
	const n = Number(value);
	return Number.isFinite(n) ? n : null;
}

export type ClauseFactParts = {
	paymentAmountMissing: boolean;
	percent: number | null;
	amount: number | null;
	triggerKey: string;
	offsetDays: number;
	dueDate: string | null;
	taskTypeKey: string;
	duration: number | null;
};

/** Compact facts for a clause row: payment %/amount and task kind/deadline. */
export function clauseFactParts(row: any): ClauseFactParts | null {
	if (!row?.IsPaymentTerm && !row?.IsTask) return null;
	const percent = clauseNumberOrNull(row.Percent);
	const amount = clauseNumberOrNull(row.Amount);
	return {
		paymentAmountMissing: !!row.IsPaymentTerm && percent == null && amount == null,
		percent: row.IsPaymentTerm ? percent : null,
		amount: row.IsPaymentTerm ? amount : null,
		triggerKey: row.IsPaymentTerm ? triggerLabelKeySafe(row.TriggerType) : '',
		offsetDays: Number(row.OffsetDays) || 0,
		dueDate: clauseDateOnly(row.DueDate),
		taskTypeKey: row.IsTask ? (row.TaskType === 'Task' ? 'Task' : 'Milestone') : '',
		duration: row.IsTask ? clauseNumberOrNull(row.Duration) : null,
	};
}

function triggerLabelKeySafe(code?: string | null): string {
	switch (code) {
		case 'OnSign':
			return 'On sign';
		case 'OnPMDone':
			return 'On PM done';
		case 'OnBanquetClose':
			return 'On banquet close';
		case 'DueDate':
			return 'Due date';
		default:
			return code ? String(code) : 'On sign';
	}
}
