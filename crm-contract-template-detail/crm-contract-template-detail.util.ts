/** Insert tokens for Quill `dataSource` — Group + SubGroup required or the left tree stays empty. */
export type CrmContractTemplateToken = {
	Code: string;
	Name: string;
	Group: string;
	SubGroup: string;
	Icon?: string;
	Color?: string;
};

/**
 * BA / CLM merge fields for banquet contract templates.
 * Mirrors industry CLM pattern: Party / Venue / Payment variable groups
 * (Zoho Contracts, Conga, Outlaw clause+variable sidebars).
 */
export const CRM_CONTRACT_TEMPLATE_TOKENS: CrmContractTemplateToken[] = [
	{ Code: 'GuestName', Name: 'Guest name', Group: 'Party', SubGroup: 'Guest', Icon: 'person-outline', Color: 'primary' },
	{ Code: 'ContractCode', Name: 'Contract code', Group: 'Party', SubGroup: 'Contract', Icon: 'document-text-outline', Color: 'primary' },
	{ Code: 'EventDate', Name: 'Event date', Group: 'Banquet', SubGroup: 'Schedule', Icon: 'calendar-outline', Color: 'tertiary' },
	{ Code: 'NumberOfGuests', Name: 'Number of guests', Group: 'Banquet', SubGroup: 'Schedule', Icon: 'people-outline', Color: 'tertiary' },
	{ Code: 'HallName', Name: 'Hall name', Group: 'Banquet', SubGroup: 'Venue', Icon: 'business-outline', Color: 'tertiary' },
	{ Code: 'Amount', Name: 'Amount', Group: 'Payment', SubGroup: 'Totals', Icon: 'cash-outline', Color: 'success' },
	{ Code: 'DepositPercent', Name: 'Deposit percent', Group: 'Payment', SubGroup: 'Totals', Icon: 'pie-chart-outline', Color: 'success' },
	{ Code: 'CompanyName', Name: 'Company name', Group: 'Party', SubGroup: 'Contract', Icon: 'briefcase-outline', Color: 'primary' },
];

/** Hide internal seed / wave remarks from the page title chrome. */
export function publicTemplateRemark(remark?: string | null, fallback?: string | null): string {
	const r = String(remark || '').trim();
	if (!r) return String(fallback || '').trim();
	if (/^wave\s*[a-z]?\s*seed$/i.test(r) || (/\bseed\b/i.test(r) && /wave/i.test(r))) {
		return String(fallback || '').trim();
	}
	return r;
}

/** Filter clause rows by name / clause no (clause library search). */
export function filterClauses(rows: any[] | null | undefined, keyword: string): any[] {
	const list = Array.isArray(rows) ? rows : [];
	const q = String(keyword || '')
		.trim()
		.toLowerCase();
	if (!q) return list;
	return list.filter((r) => {
		const name = String(r?.Name || '').toLowerCase();
		const no = String(r?.ClauseNo || '').toLowerCase();
		return name.includes(q) || no.includes(q);
	});
}

/** Default workspace tab: Document when template exists; Settings when creating. */
export function defaultTemplateSegment(hasId: boolean): 's1' | 's2' | 's3' {
	return hasId ? 's1' : 's3';
}
