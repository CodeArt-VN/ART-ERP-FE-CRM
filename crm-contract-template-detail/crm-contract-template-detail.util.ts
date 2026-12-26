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
	{ Code: 'SignDate', Name: 'Sign date', Group: 'Banquet', SubGroup: 'Event schedule', Icon: 'calendar-outline', Color: 'tertiary' },
	{ Code: 'EventDate', Name: 'Event date', Group: 'Banquet', SubGroup: 'Event schedule', Icon: 'calendar-outline', Color: 'tertiary' },
	{ Code: 'NumberOfGuests', Name: 'Number of guests', Group: 'Banquet', SubGroup: 'Event schedule', Icon: 'people-outline', Color: 'tertiary' },
	{ Code: 'HallName', Name: 'Hall name', Group: 'Banquet', SubGroup: 'Venue', Icon: 'business-outline', Color: 'tertiary' },
	{ Code: 'Amount', Name: 'Amount', Group: 'Payment', SubGroup: 'Totals', Icon: 'cash-outline', Color: 'success' },
	{ Code: 'DepositPercent', Name: 'Deposit percent', Group: 'Payment', SubGroup: 'Totals', Icon: 'pie-chart-outline', Color: 'success' },
	{ Code: 'CompanyName', Name: 'Company name', Group: 'Party', SubGroup: 'Contract', Icon: 'briefcase-outline', Color: 'primary' },
];

/** Variable schema the CRM template screen passes into the shared editor. */
export function crmContractEditorVariables(label: (key: string) => string) {
	return [
		{ code: 'guest_name', name: label('Guest name'), order: 1, group: label('Customer'), icon: 'person-outline', color: 'primary', description: label('Guest who booked the banquet'), required: true, dataType: 'text' as const },
		{ code: 'company_name', name: label('Company name'), order: 2, group: label('Customer'), icon: 'briefcase-outline', color: 'primary', description: label('Company signing the contract'), dataType: 'text' as const },
		{ code: 'contract_code', name: label('Contract code'), order: 1, group: label('Contract'), icon: 'document-text-outline', color: 'success', description: label('Contract number printed on the document'), required: true, dataType: 'text' as const },
		{ code: 'amount', name: label('Amount'), order: 2, group: label('Contract'), icon: 'cash-outline', color: 'success', description: label('Contract total amount'), dataType: 'money' as const },
		{ code: 'deposit_percent', name: label('Deposit percent'), order: 3, group: label('Contract'), icon: 'pie-chart-outline', color: 'success', description: label('Deposit percent due at signing'), dataType: 'number' as const },
		{ code: 'sign_date', name: label('Sign date'), order: 1, group: label('Dates'), icon: 'calendar-outline', color: 'tertiary', description: label('Date both parties sign'), required: true, dataType: 'date' as const },
		{ code: 'event_date', name: label('Event date'), order: 2, group: label('Dates'), icon: 'calendar-outline', color: 'tertiary', description: label('Banquet event date'), dataType: 'date' as const },
		{ code: 'hall_name', name: label('Hall name'), order: 3, group: label('Dates'), icon: 'business-outline', color: 'tertiary', description: label('Hall booked for the banquet'), dataType: 'text' as const },
		{ code: 'number_of_guests', name: label('Number of guests'), order: 4, group: label('Dates'), icon: 'people-outline', color: 'tertiary', description: label('Expected number of guests'), dataType: 'number' as const },
	];
}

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

/** Merge tokens such as [GuestName] stay unfilled on a template preview. */
export function unfilledTemplatePlaceholders(html?: string | null): string[] {
	const found = String(html || '').match(/\[[A-Za-z][A-Za-z0-9_]*\]/g) || [];
	return [...new Set(found)];
}

/** Review preview shows the field name, not the internal code. */
export function previewTemplateHtml(html: string | null | undefined, labelOf: (code: string) => string): string {
	return String(html || '').replace(/\[([A-Za-z][A-Za-z0-9_]*)\]/g, (_all, code: string) => {
		const label = String(labelOf(code) || code).trim() || code;
		return '«' + label + '»';
	});
}

/** Pull paragraph text out of WordprocessingML so an uploaded template can open in the editor. */
export function htmlFromWordprocessingXml(xml: string): string {
	const paragraphs = String(xml || '').match(/<w:p[\s>][\s\S]*?<\/w:p>/g) || [];
	const lines = paragraphs
		.map((paragraph) => {
			const texts = paragraph.match(/<w:t[^>]*>[\s\S]*?<\/w:t>/g) || [];
			return texts
				.map((node) =>
					node
						.replace(/<[^>]+>/g, '')
						.replace(/&amp;/g, '&')
						.replace(/&lt;/g, '<')
						.replace(/&gt;/g, '>')
						.replace(/&quot;/g, '"')
				)
				.join('');
		})
		.filter((line) => line.trim().length > 0);
	return lines.map((line) => '<p>' + escapeHtml(line) + '</p>').join('');
}

function escapeHtml(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export type TemplateClauseOverviewRow = {
	Id: number;
	IDParent: number | null;
	depth: number;
	Name: string;
	ClauseNo: string;
	IsTask: boolean;
	IsPaymentTerm: boolean;
	Percent: number | null;
	Amount: number | null;
	TriggerType: string;
	OffsetDays: number;
	ContentHtml: string;
};

export type TemplateClauseOverview = {
	rows: TemplateClauseOverviewRow[];
};

function clauseId(value: unknown): number {
	const n = Number(value);
	return Number.isFinite(n) && n > 0 ? n : 0;
}

function parentId(value: unknown): number | null {
	const n = Number(value);
	return Number.isFinite(n) && n > 0 ? n : null;
}

function sortClauseRows<T extends { Sort?: number | null; Id?: number }>(rows: T[]): T[] {
	return [...rows].sort((a, b) => (a.Sort ?? 9999) - (b.Sort ?? 9999) || (a.Id || 0) - (b.Id || 0));
}

/** All template clauses flattened as a parent-child tree. */
export function buildTaskPaymentOverview(clauses: any[] | null | undefined): TemplateClauseOverview {
	const list = Array.isArray(clauses) ? clauses.filter((row) => clauseId(row?.Id)) : [];
	const ids = new Set(list.map((row) => clauseId(row.Id)));
	const children = new Map<number | null, any[]>();
	list.forEach((row) => {
		const pid = parentId(row.IDParent);
		const key = pid && ids.has(pid) ? pid : null;
		const bucket = children.get(key) || [];
		bucket.push(row);
		children.set(key, bucket);
	});

	const rows: TemplateClauseOverviewRow[] = [];
	const walk = (pid: number | null, depth: number) => {
		sortClauseRows(children.get(pid) || []).forEach((row) => {
			const id = clauseId(row.Id);
			rows.push({
				Id: id,
				IDParent: parentId(row.IDParent),
				depth,
				Name: String(row.Name || ''),
				ClauseNo: String(row.ClauseNo || ''),
				IsTask: !!row.IsTask,
				IsPaymentTerm: !!row.IsPaymentTerm,
				Percent: row.Percent == null || row.Percent === '' ? null : Number(row.Percent),
				Amount: row.Amount == null || row.Amount === '' ? null : Number(row.Amount),
				TriggerType: String(row.TriggerType || ''),
				OffsetDays: Number(row.OffsetDays) || 0,
				ContentHtml: String(row.ContentHtml || ''),
			});
			walk(id, depth + 1);
		});
	};
	walk(null, 0);

	return { rows };
}

/** CSS Paged.js uses to split the template preview into A4 sheets. */
export function crmContractA4PreviewCss(): string {
	return `
@page { size: A4; margin: 18mm 16mm; }
.crm-a4-doc { line-height: 1.65; color: var(--ion-text-color); }
.crm-a4-doc p, .crm-a4-doc ol, .crm-a4-doc ul { margin: 0; }
.ql-align-center { text-align: center; }
.ql-align-right { text-align: right; }
.ql-align-justify { text-align: justify; }
.crm-a4-doc ol, .crm-a4-doc ul { padding-left: 1.5em; }
.crm-a4-doc li { list-style-type: none; padding-left: 1.5em; position: relative; }
.crm-a4-doc li > .ql-ui:before { display: inline-block; margin-left: -1.5em; margin-right: 0.3em; text-align: right; white-space: nowrap; width: 1.2em; }
.crm-a4-doc li[data-list=bullet] > .ql-ui:before { content: '\\2022'; }
.crm-a4-doc li[data-list=ordered] { counter-increment: list-0; }
.crm-a4-doc li[data-list=ordered] > .ql-ui:before { content: counter(list-0, decimal) '. '; }
.pagedjs_area, .pagedjs_page_content { overflow: hidden; }
.pagedjs_pages { display: flex; flex-direction: column; align-items: center; gap: 16px; }
.pagedjs_page, .pagedjs_sheet { background: var(--table-row-background, var(--feature-background-top)); }
.pagedjs_sheet { border: 1px solid var(--menu-right-border-color); box-sizing: border-box; }
`;
}

/** Plain clause text for the library list, so saved content is visible without opening the editor. */
export function clausePlainText(html?: string | null, max = 90): string {
	const text = String(html || '')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&nbsp;/gi, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	if (!text) return '';
	return text.length > max ? text.slice(0, max - 1) + '…' : text;
}
