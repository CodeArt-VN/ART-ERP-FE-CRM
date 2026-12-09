/** Maps app-data-table Name filter to BE CustomerName (code / name / phone). */
export function mapOutletNameFilterToCustomerName(query: Record<string, any> = {}): Record<string, any> {
	const q = { ...query };
	if (q.Name !== undefined && q.Name !== null && q.Name !== '') {
		q.CustomerName = q.Name;
	} else {
		delete q.CustomerName;
	}
	delete q.Name;
	return q;
}

/** Cycles IsPersonal filter: unset → true (Personal) → false (Company) → unset. */
export function nextIsPersonalFilter(current: boolean | '' | null | undefined): boolean | '' {
	if (current === true) {
		return false;
	}
	if (current === false) {
		return '';
	}
	return true;
}

export type OutletAddressParts = {
	Contact?: string | null;
	Phone1?: string | null;
	AddressLine1?: string | null;
	Ward?: string | null;
	District?: string | null;
};

/** Join non-empty address parts; empty → '' (do not render ", ,"). */
export function formatOutletAddressLine(a?: OutletAddressParts | null): string {
	return [a?.AddressLine1, a?.Ward, a?.District]
		.map((part) => (part == null ? '' : String(part).trim()))
		.filter((part) => !!part)
		.join(', ');
}

export function hasOutletAddressContent(a?: OutletAddressParts | null): boolean {
	return !!(a?.Contact || a?.Phone1 || formatOutletAddressLine(a));
}
