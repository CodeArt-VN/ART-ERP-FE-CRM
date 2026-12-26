/** Pure helpers for hall-booking ledger (datatable: days × halls). No Angular, no HTTP. */

import { buildHallResourceTree, formatHallCount, isHallEventFocusMatch } from './hall-booking-calendar.util';
import { toLunarBracketLabel } from './hall-booking-lunar.util';
import { bookableHallSelectOptions, bookingStatusColor, formatBookingEventLabel, pad2, parseDateTimeLocal } from './hall-booking.util';

export type HallLedgerRangeUnit = 'day' | 'week' | 'month';
/** calendar = datatable halls×slots; ledger = datatable days×halls. */
export type HallBookingViewMode = 'calendar' | 'ledger';

export type HallLedgerColumn = {
	Id: number;
	Name: string;
	/** Row field key for this hall column (`h{Id}`). */
	property: string;
};

export type HallLedgerCellBooking = {
	Id: number;
	Status: string;
	label: string;
	/** Full tooltip (time + title); visible label matches calendar event title. */
	title: string;
	/** Ionic color token aligned with calendar event colors. */
	Color: string;
	/** Deep-link from opportunity — page applies theme `.blink` for ~2s. */
	isFocus?: boolean;
	raw: any;
};

/** yyyy-MM-dd local calendar key. */
export function toDateKey(d: Date | string | null | undefined): string {
	const x = d instanceof Date ? d : d ? new Date(d) : null;
	if (!x || Number.isNaN(x.getTime())) return '';
	return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`;
}

/** Display dd/MM for ledger Date column. */
export function toDateLabel(d: Date | string | null | undefined): string {
	const x = d instanceof Date ? d : d ? new Date(d) : null;
	if (!x || Number.isNaN(x.getTime())) return '';
	return `${pad2(x.getDate())}/${pad2(x.getMonth() + 1)}`;
}

/** ngx-translate keys: Mon→T2, Tue→T3, … Sat→T7, Sun→CN. */
export const LEDGER_WEEKDAY_KEYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** 3-letter weekday key for `| translate` (en Mon / vi T2). */
export function toWeekdayKey(d: Date | string | null | undefined): (typeof LEDGER_WEEKDAY_KEYS)[number] | '' {
	const x = d instanceof Date ? d : d ? new Date(d) : null;
	if (!x || Number.isNaN(x.getTime())) return '';
	return LEDGER_WEEKDAY_KEYS[x.getDay()] || '';
}

/** Saturday / Sunday — ledger row wash like table header. */
export function isWeekendDay(d: Date | string | null | undefined): boolean {
	const x = d instanceof Date ? d : d ? new Date(d) : null;
	if (!x || Number.isNaN(x.getTime())) return false;
	const dow = x.getDay();
	return dow === 0 || dow === 6;
}

/** Toggle highlighted ledger day key (click Date cell). Empty key → unchanged. */
export function toggleLedgerHighlightKey(
	current: string | null | undefined,
	rowId: string | null | undefined
): string | null {
	const key = String(rowId || '').trim();
	if (!key) return current ?? null;
	return current === key ? null : key;
}

export function hallBookingModeFromQuery(mode: string | null | undefined): HallBookingViewMode | null {
	const v = String(mode || '').toLowerCase();
	if (v === 'ledger' || v === 'book') return 'ledger';
	/* Legacy calendar-v2 alias → calendar (datatable halls×slots). */
	if (v === 'calendar' || v === 'calendar-v2' || v === 'calendarv2' || v === 'cal-v2') return 'calendar';
	return null;
}

/** Persist calendar/ledger segment across visits to the form. */
export const HALL_BOOKING_VIEW_MODE_KEY = 'hall-booking.viewMode';

export function readStoredHallBookingViewMode(storage: Pick<Storage, 'getItem'> = localStorage): HallBookingViewMode | null {
	try {
		return hallBookingModeFromQuery(storage.getItem(HALL_BOOKING_VIEW_MODE_KEY));
	} catch {
		return null;
	}
}

export function writeStoredHallBookingViewMode(mode: HallBookingViewMode, storage: Pick<Storage, 'setItem'> = localStorage): void {
	if (mode !== 'calendar' && mode !== 'ledger') return;
	try {
		storage.setItem(HALL_BOOKING_VIEW_MODE_KEY, mode);
	} catch {
		/* private mode / quota — ignore */
	}
}

/** Persist Day / Week / Month range (same across calendar ↔ ledger). */
export const HALL_BOOKING_RANGE_UNIT_KEY = 'hall-booking.rangeUnit';

export function hallBookingRangeUnitFromValue(unit: string | null | undefined): HallLedgerRangeUnit | null {
	const v = String(unit || '').toLowerCase();
	if (v === 'day' || v === 'week' || v === 'month') return v;
	return null;
}

export function readStoredHallBookingRangeUnit(storage: Pick<Storage, 'getItem'> = localStorage): HallLedgerRangeUnit | null {
	try {
		return hallBookingRangeUnitFromValue(storage.getItem(HALL_BOOKING_RANGE_UNIT_KEY));
	} catch {
		return null;
	}
}

export function writeStoredHallBookingRangeUnit(unit: HallLedgerRangeUnit, storage: Pick<Storage, 'setItem'> = localStorage): void {
	if (unit !== 'day' && unit !== 'week' && unit !== 'month') return;
	try {
		storage.setItem(HALL_BOOKING_RANGE_UNIT_KEY, unit);
	} catch {
		/* private mode / quota — ignore */
	}
}

/** Persist calendar name-column width (px) across visits. */
export const HALL_BOOKING_CAL_NAME_COL_WIDTH_KEY = 'hall-booking.calNameColWidth';
export const HALL_BOOKING_CAL_NAME_COL_WIDTH_DEFAULT = 220;
export const HALL_BOOKING_CAL_NAME_COL_WIDTH_MIN = 140;
export const HALL_BOOKING_CAL_NAME_COL_WIDTH_MAX = 420;

/** Clamp name-column width to the allowed px range (null/NaN → default). */
export function clampHallBookingCalNameColWidth(width: number | null | undefined): number {
	if (width == null) return HALL_BOOKING_CAL_NAME_COL_WIDTH_DEFAULT;
	const n = Number(width);
	if (!Number.isFinite(n)) return HALL_BOOKING_CAL_NAME_COL_WIDTH_DEFAULT;
	return Math.min(HALL_BOOKING_CAL_NAME_COL_WIDTH_MAX, Math.max(HALL_BOOKING_CAL_NAME_COL_WIDTH_MIN, Math.round(n)));
}

/** Apply pointer delta to the drag-start width, then clamp. */
export function nextHallBookingCalNameColWidth(startWidth: number, deltaX: number): number {
	return clampHallBookingCalNameColWidth(Number(startWidth) + Number(deltaX));
}

/** Extra px when double-click fits the Name column to content (handle gutter + cell pad). */
export const HALL_BOOKING_CAL_NAME_COL_FIT_PAD = 16;

/**
 * Fit Name column width from measured content widths (scroll/natural), then clamp.
 * Empty / non-finite measurements → default (via clamp of pad-only).
 */
export function fitHallBookingCalNameColWidth(
	contentWidths: Array<number | null | undefined> | null | undefined,
	pad: number = HALL_BOOKING_CAL_NAME_COL_FIT_PAD
): number {
	let max = 0;
	(contentWidths || []).forEach((w) => {
		const n = Number(w);
		if (Number.isFinite(n) && n > max) max = n;
	});
	const padN = Number.isFinite(Number(pad)) ? Number(pad) : HALL_BOOKING_CAL_NAME_COL_FIT_PAD;
	return clampHallBookingCalNameColWidth(max + padN);
}

export function readStoredHallBookingCalNameColWidth(storage: Pick<Storage, 'getItem'> = localStorage): number | null {
	try {
		const raw = storage.getItem(HALL_BOOKING_CAL_NAME_COL_WIDTH_KEY);
		if (raw == null || raw === '') return null;
		const n = Number(raw);
		if (!Number.isFinite(n)) return null;
		return clampHallBookingCalNameColWidth(n);
	} catch {
		return null;
	}
}

export function writeStoredHallBookingCalNameColWidth(width: number, storage: Pick<Storage, 'setItem'> = localStorage): void {
	const clamped = clampHallBookingCalNameColWidth(width);
	try {
		storage.setItem(HALL_BOOKING_CAL_NAME_COL_WIDTH_KEY, String(clamped));
	} catch {
		/* private mode / quota — ignore */
	}
}

/**
 * Merge hall-booking query params after Day/Week/Month or calendar/ledger change
 * so F5 keeps the user's range (opp deep-links omit `view` and rely on localStorage).
 */
export function mergeHallBookingQueryParams(
	current: Record<string, string | null | undefined> | { get: (name: string) => string | null; keys?: Iterable<string> },
	patch: { view?: HallLedgerRangeUnit | null; mode?: HallBookingViewMode | null }
): Record<string, string> {
	const out: Record<string, string> = {};
	if (typeof (current as any)?.get === 'function') {
		const map = current as { get: (name: string) => string | null; keys: Iterable<string> };
		for (const key of map.keys || []) {
			const v = map.get(key);
			if (v != null && v !== '') out[key] = v;
		}
	} else {
		Object.entries(current as Record<string, string | null | undefined>).forEach(([k, v]) => {
			if (v != null && v !== '') out[k] = String(v);
		});
	}
	if (patch.view === null) delete out['view'];
	else if (patch.view) out['view'] = patch.view;
	if (patch.mode === null) delete out['mode'];
	else if (patch.mode) out['mode'] = patch.mode;
	return out;
}

export function rangeUnitFromFcView(view: string | null | undefined): HallLedgerRangeUnit {
	const v = String(view || '');
	if (v === 'resourceTimelineDay' || v === 'day') return 'day';
	if (v === 'resourceTimelineMonth' || v === 'month') return 'month';
	return 'week';
}

export function fcViewFromRangeUnit(unit: HallLedgerRangeUnit): string {
	if (unit === 'day') return 'resourceTimelineDay';
	if (unit === 'month') return 'resourceTimelineMonth';
	return 'resourceTimelineWeek';
}

/** Inclusive local day bounds for Day / Week (Mon-first) / Month. */
export function ledgerRangeBounds(anchor: Date, unit: HallLedgerRangeUnit, firstDay = 1): { from: Date; to: Date } {
	const a = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
	if (unit === 'day') {
		const from = new Date(a);
		from.setHours(0, 0, 0, 0);
		const to = new Date(a);
		to.setHours(23, 59, 59, 999);
		return { from, to };
	}
	if (unit === 'week') {
		const dow = a.getDay();
		const diff = (dow - firstDay + 7) % 7;
		const from = new Date(a);
		from.setDate(a.getDate() - diff);
		from.setHours(0, 0, 0, 0);
		const to = new Date(from);
		to.setDate(from.getDate() + 6);
		to.setHours(23, 59, 59, 999);
		return { from, to };
	}
	const from = new Date(a.getFullYear(), a.getMonth(), 1, 0, 0, 0, 0);
	const to = new Date(a.getFullYear(), a.getMonth() + 1, 0, 23, 59, 59, 999);
	return { from, to };
}

export function ledgerDayList(from: Date, to: Date): Date[] {
	const days: Date[] = [];
	const cur = new Date(from.getFullYear(), from.getMonth(), from.getDate());
	const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
	while (cur <= end) {
		days.push(new Date(cur));
		cur.setDate(cur.getDate() + 1);
	}
	return days;
}

/** Shift anchor by one Day / Week / Month step. */
export function shiftLedgerAnchor(anchor: Date, unit: HallLedgerRangeUnit, dir: number): Date {
	const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
	if (unit === 'day') d.setDate(d.getDate() + dir);
	else if (unit === 'week') d.setDate(d.getDate() + 7 * dir);
	else d.setMonth(d.getMonth() + dir);
	return d;
}

/**
 * Walk calendar resource tree DFS and collect hall / hall-group / line
 * in the same top→bottom order as calendar rows (Branch → Floor → Hall → Line).
 */
export function ledgerColumnsFromResourceTree(tree: any[]): HallLedgerColumn[] {
	const out: HallLedgerColumn[] = [];
	const seen = new Set<number>();
	const walk = (nodes: any[]) => {
		(nodes || []).forEach((n) => {
			const t = n?.nodeType ?? n?.extendedProps?.nodeType;
			if (t === 'hall' || t === 'hall-group' || t === 'line') {
				const id = Number(n.IDHall ?? n.id);
				if (Number.isFinite(id) && id > 0 && !seen.has(id)) {
					seen.add(id);
					out.push({
						Id: id,
						Name: String(n.Name || n.title || id),
						property: `h${id}`,
					});
				}
			}
			if (n?.children?.length) walk(n.children);
		});
	};
	walk(tree);
	return out;
}

/** Synthesize branch meta from halls when caller has no branch list. */
function branchesFromHalls(halls: any[]): { Id: number; Name?: string }[] {
	const map = new Map<number, string>();
	(halls || []).forEach((h) => {
		const id = Number(h?.IDBranch);
		if (!Number.isFinite(id) || id <= 0 || map.has(id)) return;
		map.set(id, String(h?.BranchName || h?.IDBranchName || id));
	});
	return [...map.entries()].map(([Id, Name]) => ({ Id, Name }));
}

/**
 * Hall columns in calendar row order: Branch → Floor → Sort/Name → Line.
 * Always builds the same resource tree as FullCalendar (never raw API order).
 */
export function buildLedgerHallColumns(
	halls: any[],
	lines: any[],
	branches?: { Id: number; Name?: string }[]
): HallLedgerColumn[] {
	const branchList = branches && branches.length ? branches : branchesFromHalls(halls);
	const tree = buildHallResourceTree({ halls, lines, branches: branchList, bookings: [] });
	const cols = ledgerColumnsFromResourceTree(tree);
	if (cols.length) return cols;
	// Fallback only when tree is empty (no halls).
	return bookableHallSelectOptions(halls, lines).map((o) => ({
		Id: o.Id,
		Name: o.Name,
		property: `h${o.Id}`,
	}));
}

/** Blank when 0 — same as calendar left Subtotal (`formatHallCount`). */
export function formatLedgerTotal(n: number | null | undefined): string {
	return formatHallCount(Number(n) || 0);
}

function dayBounds(day: Date): { start: number; end: number } {
	const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0).getTime();
	const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999).getTime();
	return { start, end };
}

function bookingOverlapsDay(booking: any, day: Date): boolean {
	const bf = parseDateTimeLocal(booking?.DateTimeFrom);
	const bt = parseDateTimeLocal(booking?.DateTimeTo);
	if (!bf || !bt) return false;
	const { start, end } = dayBounds(day);
	return bf.getTime() < end && bt.getTime() > start;
}

/** Same label as calendar `bookingToEvent`: `HH:mm-HH:mm Opp name`. */
function cellLabel(booking: any): string {
	return formatBookingEventLabel(booking);
}

export const LEDGER_SUBTOTAL_ROW_ID = '__subtotal__';

export function isLedgerSubtotalRow(row: any): boolean {
	return row?.Id === LEDGER_SUBTOTAL_ROW_ID || !!row?.isSubtotal;
}

/**
 * One row per day + trailing Subtotal row.
 * Each hall column holds `HallLedgerCellBooking[]`; day rows also have numeric `Subtotal`.
 * Subtotal row: Date label, per-hall counts under each property, grand total in `Subtotal`.
 */
export function buildLedgerRows(
	days: Date[],
	columns: HallLedgerColumn[],
	bookings: any[],
	statusColor: (s: string) => string = bookingStatusColor,
	focus?: { bookingId?: number | null; opportunityId?: number | null } | null
): any[] {
	const cols = columns || [];
	const list = bookings || [];
	const todayKey = toDateKey(new Date());
	const dayRows = (days || []).map((day) => {
		const key = toDateKey(day);
		const row: any = {
			Id: key,
			Date: key,
			DateLabel: toDateLabel(day),
			WeekdayKey: toWeekdayKey(day),
			LunarLabel: toLunarBracketLabel(day),
			DateObj: day,
			isSubtotal: false,
			isToday: key === todayKey,
			isWeekend: isWeekendDay(day),
		};
		let dayTotal = 0;
		cols.forEach((c) => {
			const cells: HallLedgerCellBooking[] = list
				.filter((b) => Number(b.IDHall) === Number(c.Id) && bookingOverlapsDay(b, day))
				.map((b) => ({
					Id: Number(b.Id),
					Status: String(b.Status || ''),
					label: cellLabel(b),
					title: cellLabel(b),
					Color: statusColor(String(b.Status || '')),
					isFocus: isHallEventFocusMatch(b, focus),
					raw: b,
				}))
				.sort((a, b) => {
					const ta = parseDateTimeLocal(a.raw?.DateTimeFrom)?.getTime() || 0;
					const tb = parseDateTimeLocal(b.raw?.DateTimeFrom)?.getTime() || 0;
					return ta - tb;
				});
			row[c.property] = cells;
			dayTotal += cells.length;
		});
		row.Subtotal = dayTotal;
		return row;
	});

	const subtotalRow: any = {
		Id: LEDGER_SUBTOTAL_ROW_ID,
		Date: 'Subtotal',
		isSubtotal: true,
	};
	let grand = 0;
	cols.forEach((c) => {
		const n = dayRows.reduce((sum, r) => sum + ((r[c.property] as HallLedgerCellBooking[])?.length || 0), 0);
		subtotalRow[c.property] = n;
		grand += n;
	});
	subtotalRow.Subtotal = grand;
	return [subtotalRow, ...dayRows];
}
