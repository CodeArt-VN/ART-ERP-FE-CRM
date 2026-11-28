export function templateHasContent(t: { ContentOfContract?: string } | null): boolean {
	return !!String(t?.ContentOfContract || '').trim();
}

/** List-row remark — hide internal seed labels like "Wave C seed". */
export function publicListRemark(remark?: string | null): string {
	const r = String(remark || '').trim();
	if (!r) return '';
	if (/^wave\s*[a-z]?\s*seed$/i.test(r) || (/\bseed\b/i.test(r) && /wave/i.test(r))) {
		return '';
	}
	return r;
}