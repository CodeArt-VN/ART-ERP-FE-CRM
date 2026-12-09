/** Client-side filter helpers for the hall-booking calendar. */

export type HallBookingFilterState = {
	Keyword: string;
	IDBranches: number[];
	Floors: string[];
	HallKinds: string[];
	Statuses: string[];
};

export function emptyHallBookingFilter(): HallBookingFilterState {
	return { Keyword: '', IDBranches: [], Floors: [], HallKinds: [], Statuses: [] };
}

export function isHallBookingFilterActive(f: HallBookingFilterState | null | undefined): boolean {
	if (!f) return false;
	return !!(
		(f.Keyword && f.Keyword.trim()) ||
		(f.IDBranches && f.IDBranches.length) ||
		(f.Floors && f.Floors.length) ||
		(f.HallKinds && f.HallKinds.length) ||
		(f.Statuses && f.Statuses.length)
	);
}

/** Deal / guest text on a booking row — never hall name/code. */
export function matchBookingKeyword(booking: any, keyword: string): boolean {
	const k = String(keyword || '')
		.trim()
		.toLowerCase();
	if (!k) return true;
	const hay =
		`${booking?.OpportunityName || ''} ${booking?.OpportunityCode || ''} ${booking?.Name || ''} ${booking?.Remark || ''} ${booking?.ContactName || ''} ${booking?.CustomerName || ''}`.toLowerCase();
	return hay.includes(k);
}

/**
 * Catalogue dims only: Center / Floor / HallKind.
 * Keyword is deal/guest — never used to drop halls here.
 */
export function filterHallRows(halls: any[], filter: HallBookingFilterState): any[] {
	const f = filter || emptyHallBookingFilter();
	const branches = new Set((f.IDBranches || []).map(Number));
	const floors = new Set((f.Floors || []).map((x) => String(x)));
	const kinds = new Set((f.HallKinds || []).map((x) => String(x)));
	return (halls || []).filter((h) => {
		if (branches.size && !branches.has(Number(h.IDBranch))) return false;
		if (floors.size) {
			const floor = String(h.Floor ?? '').trim();
			if (!floors.has(floor)) return false;
		}
		if (kinds.size && !kinds.has(String(h.HallKind || ''))) return false;
		return true;
	});
}

/** Keep lines whose parent hall remains after hall filtering. */
export function filterLineRows(lines: any[], halls: any[]): any[] {
	const parents = new Set((halls || []).map((h) => Number(h.Id)));
	return (lines || []).filter((l) => parents.has(Number(l.IDParent)));
}

/** Bookings whose hall is in the leaf id set; optional status filter. */
export function filterBookingRows(bookings: any[], leafIds: Set<string> | string[], statuses?: string[]): any[] {
	const ids = leafIds instanceof Set ? leafIds : new Set((leafIds || []).map(String));
	// Empty allow-list = nothing visible. (Old `ids.size &&` kept ALL bookings → FC hang on orphan events.)
	if (!ids.size) return [];
	const st = new Set((statuses || []).map(String));
	return (bookings || []).filter((b) => {
		if (!ids.has(String(b.IDHall))) return false;
		if (st.size && !st.has(String(b.Status || ''))) return false;
		return true;
	});
}

/**
 * Leaf ids used to keep bookings that belong to the visible catalogue.
 * Always include the hall id itself — Bizfly sync / Book API store IDHall on the hall,
 * while the calendar may also show Line children.
 */
export function leafIdsForHalls(halls: any[], lines: any[]): Set<string> {
	const out = new Set<string>();
	const linesByParent = new Map<number, any[]>();
	(lines || []).forEach((l) => {
		const p = Number(l.IDParent);
		if (!linesByParent.has(p)) linesByParent.set(p, []);
		linesByParent.get(p)!.push(l);
	});
	(halls || []).forEach((h) => {
		out.add(String(h.Id));
		const kids = linesByParent.get(Number(h.Id)) || [];
		kids.forEach((l) => out.add(String(l.Id)));
	});
	return out;
}

/**
 * Keyword = deal / guest text only (never hall name/code).
 * Never drop halls/lines — only filter bookings.
 */
export function applyKeywordFilter(
	halls: any[],
	lines: any[],
	bookings: any[],
	keyword: string
): { halls: any[]; lines: any[]; bookings: any[] } {
	const k = String(keyword || '').trim();
	const allHalls = halls || [];
	const allLines = lines || [];
	if (!k) return { halls: allHalls, lines: allLines, bookings: bookings || [] };
	const keptBookings = (bookings || []).filter((b) => matchBookingKeyword(b, k));
	return { halls: allHalls, lines: allLines, bookings: keptBookings };
}

/**
 * Drop halls/lines with no booking in the current booking set.
 * Hall with lines: keep only booked lines; drop hall if none remain.
 * Hall without lines: keep only if it has a booking.
 */
export function hideUnbookedHallsAndLines(halls: any[], lines: any[], bookings: any[]): { halls: any[]; lines: any[] } {
	const booked = new Set((bookings || []).map((b) => String(b.IDHall)));
	const linesByParent = new Map<number, any[]>();
	(lines || []).forEach((l) => {
		const p = Number(l.IDParent);
		if (!linesByParent.has(p)) linesByParent.set(p, []);
		linesByParent.get(p)!.push(l);
	});

	const keptLines: any[] = [];
	const keptHalls: any[] = [];
	(halls || []).forEach((h) => {
		const kids = linesByParent.get(Number(h.Id)) || [];
		if (!kids.length) {
			if (booked.has(String(h.Id))) keptHalls.push(h);
			return;
		}
		const bookedKids = kids.filter((l) => booked.has(String(l.Id)));
		const hallBooked = booked.has(String(h.Id));
		if (!bookedKids.length && !hallBooked) return;
		keptHalls.push(h);
		keptLines.push(...bookedKids);
	});
	return { halls: keptHalls, lines: keptLines };
}
