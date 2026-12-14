/** Map hall / booking rows → FullCalendar nested resources (Branch → Floor → Hall → Line). */

import { bookingStatusColor, formatBookingEventLabel, isHallBookingCanceled } from './hall-booking.util';

export type HallResourceNodeType = 'branch' | 'floor' | 'hall' | 'hall-group' | 'line';
export type HallSlotUnit = 'day' | 'hour';

/** Day/hour subtotal grid: only the hour Day view uses hour slots; Week/Month use day columns. */
export function hallCalendarSlotUnit(viewType: string | null | undefined): HallSlotUnit {
	return viewType === 'resourceTimelineDay' ? 'hour' : 'day';
}

/** Resolve theme colors via getCss only — never hardcode hex. Token from SYS_Status Color. */
export function bookingStatusEventColor(
	status: string,
	getCss: (name: string) => string,
	statusList: any[] = []
): { bg: string; text: string; token: string } {
	const token = bookingStatusColor(status, statusList);
	return {
		token,
		bg: getCss(`--ion-color-${token}`) || '',
		text: getCss(`--ion-color-${token}-contrast`) || '',
	};
}

/**
 * FullCalendar resource id for a booking.
 * Halls with Line children use `hall:{id}` as the group row; bookings from sync/Book sit on the hall id.
 */
export function bookingResourceId(booking: any, hallIdsWithLines?: Set<number> | number[]): string {
	const hid = Number(booking?.IDHall);
	const withLines =
		hallIdsWithLines instanceof Set ? hallIdsWithLines : new Set((hallIdsWithLines || []).map(Number).filter((n) => Number.isFinite(n) && n > 0));
	if (Number.isFinite(hid) && withLines.has(hid)) return `hall:${hid}`;
	return String(booking?.IDHall ?? '');
}

export function bookingToEvent(
	booking: any,
	getCss: (name: string) => string,
	hallIdsWithLines?: Set<number> | number[],
	statusList: any[] = []
): any {
	const status = String(booking?.Status || '');
	const colors = bookingStatusEventColor(status, getCss, statusList);
	const token = colors.token;
	// Paint via theme CSS class; strikethrough only Canceled (never Hold).
	const classParts = [`hall-event--${token}`];
	if (isHallBookingCanceled(status)) classParts.push('hall-event-cancelled');
	return {
		id: String(booking.Id),
		resourceId: bookingResourceId(booking, hallIdsWithLines),
		title: formatBookingEventLabel(booking),
		start: booking.DateTimeFrom,
		end: booking.DateTimeTo,
		// Prefer CSS variables from theme; empty → class `hall-event--*` paints.
		color: colors.bg || undefined,
		contrastColor: colors.text || undefined,
		className: classParts.join(' '),
		extendedProps: { booking, statusColor: token },
	};
}

export function eventsFromBookings(
	bookings: any[],
	getCss: (name: string) => string,
	hallIdsWithLines?: Set<number> | number[],
	statusList: any[] = []
): any[] {
	return (bookings || []).map((b) => bookingToEvent(b, getCss, hallIdsWithLines, statusList));
}

/**
 * Deep-link focus:
 * - `idOpportunity` set → every event of that opp (from-opp must highlight the whole cluster)
 * - only `booking` set → that one booking
 */
export function isHallEventFocusMatch(
	booking: { Id?: any; IDOpportunity?: any } | null | undefined,
	focus?: { bookingId?: number | null; opportunityId?: number | null } | null
): boolean {
	const bid = Number(focus?.bookingId);
	const oid = Number(focus?.opportunityId);
	const hasBid = Number.isFinite(bid) && bid > 0;
	const hasOid = Number.isFinite(oid) && oid > 0;
	if (!hasBid && !hasOid) return false;
	if (hasOid) return Number(booking?.IDOpportunity) === oid;
	return Number(booking?.Id) === bid;
}

/**
 * Mark focused booking(s) with `hall-event-focus` + `shine` (common.scss).
 * With idOpportunity: all opp events. `blink` only on ?booking= when both are present; else all focused.
 */
export function applyHallEventFocus(
	events: any[],
	focus?: { bookingId?: number | null; opportunityId?: number | null; blink?: boolean }
): any[] {
	const hasFocus =
		(Number.isFinite(Number(focus?.bookingId)) && Number(focus?.bookingId) > 0) ||
		(Number.isFinite(Number(focus?.opportunityId)) && Number(focus?.opportunityId) > 0);
	if (!hasFocus) return events || [];
	const blinkId = Number(focus?.bookingId);
	const blinkOnlyOne = focus?.blink && Number.isFinite(blinkId) && blinkId > 0 && Number(focus?.opportunityId) > 0;
	return (events || []).map((ev) => {
		if (ev?.extendedProps?.isSubtotal) return ev;
		const b = ev?.extendedProps?.booking || {};
		if (!isHallEventFocusMatch(b, focus)) return ev;
		const base = String(ev.className || ev.classNames || '')
			.split(/\s+/)
			.filter(Boolean);
		const classParts = [
			...base.filter((c) => c !== 'hall-event-focus' && c !== 'shine' && c !== 'blink'),
			'hall-event-focus',
			'shine',
		];
		if (focus?.blink) {
			if (!blinkOnlyOne || Number(b.Id) === blinkId) classParts.push('blink');
		}
		return {
			...ev,
			className: classParts.join(' '),
			extendedProps: { ...(ev.extendedProps || {}), isFocus: true },
		};
	});
}

/** Hall ids that have at least one Line child — used to map booking.IDHall → `hall:{id}`. */
export function hallIdsWithLinesFrom(halls: any[], lines: any[]): Set<number> {
	const parents = new Set((lines || []).map((l) => Number(l.IDParent)).filter((n) => Number.isFinite(n) && n > 0));
	const out = new Set<number>();
	(halls || []).forEach((h) => {
		const id = Number(h.Id);
		if (parents.has(id)) out.add(id);
	});
	return out;
}

/** Inclusive calendar-day span. */
export function dayCountInclusive(from: Date | string, to: Date | string): number {
	const a = new Date(from);
	const b = new Date(to);
	const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
	const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
	return Math.max(1, Math.round((utcB - utcA) / 86400000) + 1);
}

/** Left "Tổng" column: count for one hall/line in the visible range. Empty when 0 (do not show). */
export function formatHallCount(bookingCount: number): string {
	const n = Math.max(0, bookingCount | 0);
	return n > 0 ? String(n) : '';
}

export function isBookableLeaf(resource: any): boolean {
	const t = resource?.extendedProps?.nodeType ?? resource?.nodeType;
	return t === 'hall' || t === 'line';
}

export function isGroupSubtotalRow(resource: any): boolean {
	const t = resource?.extendedProps?.nodeType ?? resource?.nodeType;
	return t === 'branch' || t === 'floor';
}

/**
 * Floor order within a branch: G (ground) = 0 first, then 1, 2, 3… then other labels.
 */
export function floorSortKey(floor: string): string {
	const f = String(floor || '').trim() || '_';
	if (f === 'G' || f === 'g' || f === '0') return '0000';
	const n = Number(f);
	if (Number.isFinite(n) && String(n) === f) return String(n).padStart(4, '0');
	return `9_${f}`;
}

function countOnLeaves(bookings: any[], leafIds: Set<string>): number {
	return (bookings || []).filter((b) => leafIds.has(String(b.IDHall))).length;
}

function leafResource(row: any, nodeType: 'hall' | 'line', bookings: any[]): any {
	const id = String(row.Id ?? row.IDHall);
	const leafIds = new Set([id]);
	const bookingCount = countOnLeaves(bookings, leafIds);
	return {
		id,
		title: row.Name || '',
		Name: row.Name || '',
		nodeType,
		hallUnits: 1,
		leafIds: [id],
		bookingCount,
		Subtotal: formatHallCount(bookingCount),
		IDBranch: row.IDBranch,
		IDHall: Number(row.Id ?? row.IDHall),
		Floor: row.Floor || '',
		HallKind: row.HallKind || '',
		LineNo: row.LineNo,
	};
}

function hallNode(hall: any, lines: any[], bookings: any[]): any {
	const kids = (lines || [])
		.filter((l) => Number(l.IDParent) === Number(hall.Id))
		.sort((a, b) => (Number(a.LineNo) || 0) - (Number(b.LineNo) || 0) || String(a.Name || '').localeCompare(String(b.Name || '')))
		.map((l) => leafResource(l, 'line', bookings));

	if (!kids.length) {
		return leafResource(hall, 'hall', bookings);
	}

	const leafIds = new Set<string>();
	// Include hall id: sync/Book store bookings on the hall even when lines exist.
	leafIds.add(String(hall.Id));
	kids.forEach((c) => (c.leafIds || []).forEach((id: string) => leafIds.add(id)));
	const bookingCount = countOnLeaves(bookings, leafIds);
	return {
		id: `hall:${hall.Id}`,
		title: hall.Name || '',
		Name: hall.Name || '',
		nodeType: 'hall-group' as HallResourceNodeType,
		hallUnits: 1,
		leafIds: [...leafIds],
		bookingCount,
		// Left Tổng = all bookings under this hall (hall id + lines).
		Subtotal: formatHallCount(bookingCount),
		IDBranch: hall.IDBranch,
		IDHall: Number(hall.Id),
		Floor: hall.Floor || '',
		HallKind: hall.HallKind || '',
		children: kids,
	};
}

/**
 * Nested FullCalendar resources: Branch → Floor → Hall → Line.
 * Branch order follows `opts.branches` (centerOptions / ops), not Name A→Z.
 * Sibling `order` is set so FullCalendar `resourceOrder: 'order'` matches ledger columns.
 * Left Subtotal = booking count in the loaded range (branch / floor / hall-group / leaf); blank when 0.
 */
export function buildHallResourceTree(opts: {
	halls: any[];
	lines?: any[];
	branches: { Id: number; Name?: string }[];
	bookings?: any[];
	floorLabel?: (floor: string) => string;
}): any[] {
	const halls = opts.halls || [];
	const lines = opts.lines || [];
	const bookings = opts.bookings || [];
	const floorLabel = opts.floorLabel || ((f) => (f ? `Floor ${f}` : 'Floor'));
	const branchName = new Map((opts.branches || []).map((b) => [Number(b.Id), b.Name || String(b.Id)]));

	const byBranch = new Map<number, any[]>();
	halls.forEach((h) => {
		const bid = Number(h.IDBranch);
		if (!byBranch.has(bid)) byBranch.set(bid, []);
		byBranch.get(bid)!.push(h);
	});

	/** Keep opts.branches order (ops / centerOptions) — never re-sort by Name (that put Le Dong before Adora). */
	const metaOrder = (opts.branches || []).map((b) => Number(b.Id)).filter((id) => byBranch.has(id));
	const seen = new Set(metaOrder);
	const extras = [...byBranch.keys()]
		.filter((id) => !seen.has(id))
		.sort((a, b) => String(branchName.get(a) || a).localeCompare(String(branchName.get(b) || b)));
	const branchIds = [...metaOrder, ...extras];

	return branchIds.map((bid, branchOrder) => {
		const branchHalls = byBranch.get(bid) || [];
		const byFloor = new Map<string, any[]>();
		branchHalls.forEach((h) => {
			const f = String(h.Floor ?? '').trim() || '_';
			if (!byFloor.has(f)) byFloor.set(f, []);
			byFloor.get(f)!.push(h);
		});
		const floors = [...byFloor.keys()].sort((a, b) => floorSortKey(a).localeCompare(floorSortKey(b)));

		const floorNodes = floors.map((f, floorOrder) => {
			const floorHalls = (byFloor.get(f) || []).sort((a, b) => (Number(a.Sort) || 0) - (Number(b.Sort) || 0) || String(a.Name || '').localeCompare(String(b.Name || '')));
			const children = floorHalls.map((h, hallOrder) => {
				const node = hallNode(h, lines, bookings);
				node.order = hallOrder;
				(node.children || []).forEach((c: any, i: number) => {
					c.order = i;
				});
				return node;
			});
			const leafIds = new Set<string>();
			let hallUnits = 0;
			children.forEach((c) => {
				hallUnits += c.hallUnits || 0;
				(c.leafIds || []).forEach((id: string) => leafIds.add(id));
			});
			const bookingCount = countOnLeaves(bookings, leafIds);
			const label = f === '_' ? floorLabel('') : floorLabel(f);
			return {
				id: `floor:${bid}:${f}`,
				title: label,
				Name: label,
				order: floorOrder,
				nodeType: 'floor' as HallResourceNodeType,
				className: 'hall-row-subtotal',
				hallUnits,
				leafIds: [...leafIds],
				bookingCount,
				Subtotal: formatHallCount(bookingCount),
				IDBranch: bid,
				Floor: f === '_' ? '' : f,
				children,
			};
		});

		const leafIds = new Set<string>();
		let hallUnits = 0;
		floorNodes.forEach((c) => {
			hallUnits += c.hallUnits || 0;
			(c.leafIds || []).forEach((id: string) => leafIds.add(id));
		});
		const bookingCount = countOnLeaves(bookings, leafIds);
		const name = branchName.get(bid) || String(bid);
		return {
			id: `branch:${bid}`,
			title: name,
			Name: name,
			order: branchOrder,
			nodeType: 'branch' as HallResourceNodeType,
			className: 'hall-row-subtotal',
			hallUnits,
			leafIds: [...leafIds],
			bookingCount,
			Subtotal: formatHallCount(bookingCount),
			IDBranch: bid,
			children: floorNodes,
		};
	});
}

/** Collect branch/floor nodes (for per-slot subtotal events on the timeline). */
export function collectGroupResources(tree: any[]): { id: string; leafIds: string[]; nodeType: string }[] {
	const out: { id: string; leafIds: string[]; nodeType: string }[] = [];
	const walk = (nodes: any[]) => {
		(nodes || []).forEach((n) => {
			if (n?.nodeType === 'branch' || n?.nodeType === 'floor') {
				out.push({ id: String(n.id), leafIds: [...(n.leafIds || [])], nodeType: n.nodeType });
			}
			if (n?.children?.length) walk(n.children);
		});
	};
	walk(tree);
	return out;
}

export function bookingOverlapsSlot(booking: any, slotStart: Date, slotEnd: Date): boolean {
	const from = new Date(booking?.DateTimeFrom || booking?.start);
	const to = new Date(booking?.DateTimeTo || booking?.end);
	if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime())) return false;
	return from < slotEnd && to > slotStart;
}

/** Build day or hour slots covering [from, to] inclusive calendar range. */
export function buildTimeSlots(from: Date, to: Date, unit: HallSlotUnit): { start: Date; end: Date }[] {
	const slots: { start: Date; end: Date }[] = [];
	if (unit === 'hour') {
		const cur = new Date(from);
		cur.setMinutes(0, 0, 0);
		const endMs = to.getTime();
		while (cur.getTime() <= endMs) {
			const start = new Date(cur);
			const end = new Date(cur);
			end.setHours(end.getHours() + 1);
			slots.push({ start, end });
			cur.setHours(cur.getHours() + 1);
		}
		return slots;
	}
	const cur = new Date(from);
	cur.setHours(0, 0, 0, 0);
	const last = new Date(to);
	last.setHours(0, 0, 0, 0);
	while (cur.getTime() <= last.getTime()) {
		const start = new Date(cur);
		const end = new Date(cur);
		end.setDate(end.getDate() + 1);
		slots.push({ start, end });
		cur.setDate(cur.getDate() + 1);
	}
	return slots;
}

/**
 * Timeline counts on branch/floor rows: plain number only (no event chrome / no time label like "12a").
 */
export function groupSlotSubtotalEvents(
	groups: { id: string; leafIds: string[] }[],
	bookings: any[],
	slots: { start: Date; end: Date }[],
	getCss?: (name: string) => string
): any[] {
	const text = (getCss && getCss('--ion-color-dark')) || '';
	const events: any[] = [];
	(groups || []).forEach((g) => {
		const leafSet = new Set((g.leafIds || []).map(String));
		const groupBookings = (bookings || []).filter((b) => leafSet.has(String(b.IDHall)));
		(slots || []).forEach((slot) => {
			const count = groupBookings.filter((b) => bookingOverlapsSlot(b, slot.start, slot.end)).length;
			if (!count) return;
			events.push({
				id: `sub:${g.id}:${slot.start.toISOString()}`,
				resourceId: g.id,
				start: slot.start,
				end: slot.end,
				title: String(count),
				// background = do not participate in FG event packing (avoids tall group rows)
				display: 'background',
				editable: false,
				startEditable: false,
				durationEditable: false,
				className: 'hall-slot-subtotal',
				color: 'transparent',
				contrastColor: text,
				extendedProps: { isSubtotal: true, count },
			});
		});
	});
	return events;
}

/**
 * FC7 theme uses hashed class names — re-attach stable markers so hall-booking SCSS
 * (written for v6 `.fc-datagrid-*` / `.fc-timeline-*`) keeps working.
 */
export function markHallFcDatagridCell(
	el: Element | null | undefined,
	opts?: { isHeader?: boolean }
): void {
	if (!el) return;
	el.classList.add('fc-datagrid-cell', 'hall-fc-cell');
	if (opts?.isHeader) el.classList.add('hall-fc-header');
}

export function markHallFcTimelineLane(el: Element | null | undefined): void {
	if (!el) return;
	el.classList.add('fc-timeline-lane', 'fc-resource', 'hall-fc-lane');
}

/** Slot header/lane: weekend (Sat/Sun) + today — replaces missing FC6 `fc-day-sat|sun|today`. */
export function markHallFcSlotChrome(
	el: Element | null | undefined,
	meta: { dow?: number; isToday?: boolean } | null | undefined
): void {
	if (!el) return;
	el.classList.add('fc-timeline-slot', 'hall-fc-slot');
	const dow = Number(meta?.dow);
	if (dow === 6) el.classList.add('fc-day-sat', 'hall-slot-weekend');
	if (dow === 0) el.classList.add('fc-day-sun', 'hall-slot-weekend');
	if (meta?.isToday) el.classList.add('fc-day-today', 'hall-slot-today');
}

const HALL_FC_ROW_SEL = '.fc-datagrid-cell[data-resource-id], .hall-fc-cell[data-resource-id], .fc-timeline-lane[data-resource-id], .hall-fc-lane[data-resource-id]';
const HALL_FC_LANE_SEL = '.fc-timeline-lane[data-resource-id], .hall-fc-lane[data-resource-id]';
const HALL_FC_SLOT_AREA_SEL =
	'.hall-fc-lane, .hall-fc-slot, .fc-timeline-lane, .fc-timeline-slot, [data-date]';

/**
 * FC timeline day slots sit in one tall overlay without data-resource-id.
 * Resolve the resource row by matching clientY to timeline lane bounds.
 */
export function resolveHallResourceIdAtY(root: ParentNode | null | undefined, clientY: number): string | null {
	if (!root) return null;
	const lanes = root.querySelectorAll(HALL_FC_LANE_SEL);
	for (let i = 0; i < lanes.length; i++) {
		const lane = lanes[i] as Element;
		const r = lane.getBoundingClientRect();
		if (clientY >= r.top && clientY < r.bottom) {
			return lane.getAttribute('data-resource-id');
		}
	}
	return null;
}

/**
 * Resource id under a pointer target: direct data-resource-id, or Y-match on timeline slots.
 */
export function resolveHallResourceIdFromPointer(
	root: ParentNode | null | undefined,
	target: EventTarget | null,
	clientY: number
): string | null {
	if (!root || !target || !(target instanceof Element)) return null;
	const direct = target.closest(HALL_FC_ROW_SEL) as Element | null;
	if (direct && root.contains(direct)) {
		return direct.getAttribute('data-resource-id');
	}
	if (target.closest(HALL_FC_SLOT_AREA_SEL)) {
		return resolveHallResourceIdAtY(root, clientY);
	}
	return null;
}

/**
 * Toggle datatable-like row hover on FC resource label cells + timeline lane only
 * (not every [data-resource-id] node — that can wash the whole grid).
 * Returns the active resource id, or null when cleared.
 */
export function applyHallCalendarRowHover(root: ParentNode | null | undefined, resourceId: string | null): string | null {
	if (!root) return null;
	root.querySelectorAll('.hall-row-hover').forEach((n) => n.classList.remove('hall-row-hover'));
	if (resourceId == null || resourceId === '') return null;
	const safe =
		typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
			? CSS.escape(resourceId)
			: String(resourceId).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
	root
		.querySelectorAll(
			`.fc-datagrid-cell[data-resource-id="${safe}"], .hall-fc-cell[data-resource-id="${safe}"], .fc-timeline-lane[data-resource-id="${safe}"], .hall-fc-lane[data-resource-id="${safe}"]`
		)
		.forEach((n) => n.classList.add('hall-row-hover'));
	return resourceId;
}

/** @deprecated */
export function hallToResource(hall: any): any {
	const id = hall?.IDHall ?? hall?.Id;
	return {
		id: String(id),
		title: hall?.Name || '',
		Name: hall?.Name || '',
		Floor: hall?.Floor || '',
		HallKind: hall?.HallKind || '',
		IDBranch: hall?.IDBranch,
		nodeType: 'hall',
	};
}

/** @deprecated */
export function resourcesFromHalls(halls: any[]): any[] {
	return (halls || []).map(hallToResource);
}
