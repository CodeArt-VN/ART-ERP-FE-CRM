/** Pure helpers for hall-booking Calendar v2 (datatable: halls × day/hour slots). No Angular, no HTTP. */

import { bookingOverlapsSlot, hallCalendarSlotUnit, isBookableLeaf, isHallEventFocusMatch, isGroupSubtotalRow } from './hall-booking-calendar.util';
import {
	formatLedgerTotal,
	HallLedgerCellBooking,
	HallLedgerRangeUnit,
	isWeekendDay,
	ledgerDayList,
	ledgerRangeBounds,
	toDateKey,
	toDateLabel,
	toWeekdayKey,
} from './hall-booking-ledger.util';
import { toLunarBracketLabel } from './hall-booking-lunar.util';
import { bookingStatusColor, formatBookingEventLabel, pad2, parseDateTimeLocal } from './hall-booking.util';

export type HallCalV2Column = {
	/** Stable slot id (yyyy-MM-dd or yyyy-MM-ddTHH). */
	Id: string;
	/** Row field key (`s…`). */
	property: string;
	/** Header primary label (dd/MM or HH:00). */
	label: string;
	WeekdayKey?: ReturnType<typeof toWeekdayKey> | '';
	LunarLabel?: string;
	isToday?: boolean;
	isWeekend?: boolean;
	start: Date;
	end: Date;
	/** hour | day — mirrors FullCalendar slot unit. */
	unit: 'hour' | 'day';
};

export type HallCalV2Row = {
	Id: string;
	Name: string;
	nodeType: string;
	isGroup: boolean;
	isBookable: boolean;
	depth: number;
	hasChildren: boolean;
	Subtotal: string;
	leafIds: string[];
	IDHall?: number;
	[property: string]: any;
};

/** Slot unit for Calendar v2 from shared Day/Week/Month range. */
export function calV2SlotUnit(rangeUnit: HallLedgerRangeUnit): 'hour' | 'day' {
	return hallCalendarSlotUnit(rangeUnit === 'day' ? 'resourceTimelineDay' : rangeUnit === 'month' ? 'resourceTimelineMonth' : 'resourceTimelineWeek');
}

function hourKey(d: Date): string {
	return `${toDateKey(d)}T${pad2(d.getHours())}`;
}

function slotProperty(id: string): string {
	return `s${id.replace(/[^a-zA-Z0-9]/g, '_')}`;
}

/**
 * Day view → 24 hour columns; Week/Month → one column per calendar day
 * (same window as FullCalendar / ledger via ledgerRangeBounds).
 */
export function buildCalV2Columns(anchor: Date, rangeUnit: HallLedgerRangeUnit, firstDay = 1): HallCalV2Column[] {
	const { from, to } = ledgerRangeBounds(anchor, rangeUnit, firstDay);
	const unit = calV2SlotUnit(rangeUnit);
	const todayKey = toDateKey(new Date());
	if (unit === 'hour') {
		const cols: HallCalV2Column[] = [];
		const cur = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 0, 0, 0, 0);
		for (let h = 0; h < 24; h++) {
			const start = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate(), h, 0, 0, 0);
			const end = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate(), h + 1, 0, 0, 0);
			const id = hourKey(start);
			cols.push({
				Id: id,
				property: slotProperty(id),
				label: `${pad2(h)}:00`,
				start,
				end,
				unit: 'hour',
				isToday: toDateKey(start) === todayKey,
			});
		}
		return cols;
	}
	return ledgerDayList(from, to).map((day) => {
		const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0);
		const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 0, 0, 0, 0);
		const id = toDateKey(day);
		return {
			Id: id,
			property: slotProperty(id),
			label: toDateLabel(day),
			WeekdayKey: toWeekdayKey(day),
			LunarLabel: toLunarBracketLabel(day),
			isToday: id === todayKey,
			isWeekend: isWeekendDay(day),
			start,
			end,
			unit: 'day',
		};
	});
}

/**
 * Flatten Branch→Floor→Hall→Line tree for datatable rows.
 * Parents in `collapsedIds` hide children (same idea as FC expand).
 */
export function flattenHallResourceRows(tree: any[], collapsedIds?: Iterable<string> | null): HallCalV2Row[] {
	const collapsed = new Set([...(collapsedIds || [])].map(String).filter(Boolean));
	const out: HallCalV2Row[] = [];
	const walk = (nodes: any[], depth: number) => {
		(nodes || []).forEach((n) => {
			if (!n) return;
			const id = String(n.id ?? '');
			const nodeType = String(n.nodeType ?? n.extendedProps?.nodeType ?? '');
			const kids = n.children || [];
			const leafIds = (n.leafIds || []).map(String);
			out.push({
				Id: id,
				Name: String(n.Name || n.title || id),
				nodeType,
				isGroup: isGroupSubtotalRow(n),
				isBookable: isBookableLeaf(n),
				depth,
				hasChildren: kids.length > 0,
				Subtotal: String(n.Subtotal || ''),
				leafIds,
				IDHall: Number(n.IDHall) || undefined,
			});
			if (kids.length && !collapsed.has(id)) walk(kids, depth + 1);
		});
	};
	walk(tree, 0);
	return out;
}

function cellLabel(booking: any): string {
	return formatBookingEventLabel(booking);
}

function bookingsForRow(row: HallCalV2Row, bookings: any[]): any[] {
	const list = bookings || [];
	if (row.isGroup) {
		const leafSet = new Set(row.leafIds || []);
		return list.filter((b) => leafSet.has(String(b.IDHall)));
	}
	if (row.nodeType === 'hall-group') {
		const hid = Number(row.IDHall);
		return list.filter((b) => Number(b.IDHall) === hid);
	}
	const hid = Number(row.IDHall);
	return list.filter((b) => Number(b.IDHall) === hid);
}

/**
 * Fill each row with per-slot cells.
 * Bookable / hall-group: `HallLedgerCellBooking[]` (ledger chip shape).
 * Branch/floor groups: numeric count per slot (FC slot subtotal).
 */
export function buildCalV2Rows(
	flatRows: HallCalV2Row[],
	columns: HallCalV2Column[],
	bookings: any[],
	statusColor: (s: string) => string = bookingStatusColor,
	focus?: { bookingId?: number | null; opportunityId?: number | null } | null
): HallCalV2Row[] {
	const cols = columns || [];
	return (flatRows || []).map((base) => {
		const row: HallCalV2Row = { ...base };
		const rowBookings = bookingsForRow(base, bookings);
		cols.forEach((c) => {
			if (base.isGroup) {
				const count = rowBookings.filter((b) => bookingOverlapsSlot(b, c.start, c.end)).length;
				row[c.property] = count > 0 ? count : '';
				return;
			}
			const cells: HallLedgerCellBooking[] = rowBookings
				.filter((b) => bookingOverlapsSlot(b, c.start, c.end))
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
		});
		return row;
	});
}

/** Toggle one parent resource id in the collapsed set (expand/collapse row). */
export function toggleCalV2CollapsedId(current: Iterable<string> | null | undefined, rowId: string | null | undefined): string[] {
	const id = String(rowId || '').trim();
	const set = new Set([...(current || [])].map(String).filter(Boolean));
	if (!id) return [...set];
	if (set.has(id)) set.delete(id);
	else set.add(id);
	return [...set];
}

/** Expand-all / collapse-all: empty set = all expanded; all parent ids = collapsed. */
export function calV2CollapsedIdsForExpandAll(tree: any[], expand: boolean): string[] {
	if (expand) return [];
	const ids: string[] = [];
	const walk = (nodes: any[]) => {
		(nodes || []).forEach((n) => {
			if (n?.children?.length) {
				ids.push(String(n.id));
				walk(n.children);
			}
		});
	};
	walk(tree);
	return ids;
}

/**
 * Classes forwarded to datatable header/body cells via `@Input() class`.
 * Do NOT use host `[class.x]` on `<datatable-column>` — those stay on the
 * directive host and never reach `.cell` (cells bind `[class]="column.class"`).
 */
export function calV2SlotColClass(col: Pick<HallCalV2Column, 'isWeekend' | 'isToday'> | null | undefined): string {
	/* Shared ledger chrome classes only — no parallel hall-cal-v2-slot-* paint classes. */
	let cls = 'col-name hall-ledger-hall-col';
	if (col?.isWeekend) cls += ' hall-ledger-weekend';
	if (col?.isToday) cls += ' hall-ledger-today';
	return cls;
}

export { formatLedgerTotal };
