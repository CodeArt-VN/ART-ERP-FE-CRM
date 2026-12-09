/** Pure helpers for hall availability / booking UI. No Angular, no HTTP. */

import { lib } from 'src/app/services/static/global-functions';
import { toolbarCommandRules } from 'src/app/services/static/toolbar-command-rules';

/** Parent Code in SYS_Status — Hold / Submitted / Unapproved / Confirmed / Canceled. */
export const HALL_BOOKING_STATUS_PARENT = 'HallBookingStatus';

/** Status waiting for approver action (toolbar badge + list default segment). */
export const HALL_BOOKING_PENDING_APPROVAL_STATUS = 'Submitted';

/** Bookable (non-terminal) statuses editable in the book modal. */
export const HALL_BOOKING_EDITABLE_STATUSES = ['Hold', 'Submitted', 'Unapproved', 'Confirmed'] as const;

/** Terminal + legacy spellings treated as read-only / strikethrough. */
export const HALL_BOOKING_TERMINAL_STATUSES = ['Canceled', 'Cancelled', 'Expired', 'Released'] as const;

export function pad2(n: number): string {
	return n < 10 ? `0${n}` : String(n);
}

/** Local datetime-local input value (yyyy-MM-ddTHH:mm). */
export function toDateTimeLocalValue(d: Date | string | null | undefined): string {
	if (!d) return '';
	const x = d instanceof Date ? d : parseDateTimeLocal(d);
	if (!x || Number.isNaN(x.getTime())) return '';
	return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}T${pad2(x.getHours())}:${pad2(x.getMinutes())}`;
}

/**
 * Book API datetime: local wall clock `yyyy-MM-ddTHH:mm:ss` — never `Date.toISOString()` / `Z`.
 * SQL `datetime` is stored without offset; UTC ISO shifts the day for VN (UTC+7).
 */
export function toApiDateTimeValue(d: Date | string | null | undefined): string {
	const local = toDateTimeLocalValue(d);
	if (!local) return '';
	return local.length === 16 ? `${local}:00` : local;
}

/**
 * Parse datetime-local / ISO / Date → Date (local wall clock for `yyyy-MM-dd[T ]HH:mm`).
 * Prefer explicit local match so Safari / Chromium do not treat bare `T` as UTC.
 */
export function parseDateTimeLocal(v: string | Date | null | undefined): Date | null {
	if (v == null || v === '') return null;
	if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
	const s = String(v).trim();
	if (!s) return null;
	const local = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/);
	if (local) {
		const y = Number(local[1]);
		const mo = Number(local[2]) - 1;
		const d = Number(local[3]);
		const h = local[4] != null ? Number(local[4]) : 0;
		const mi = local[5] != null ? Number(local[5]) : 0;
		const sec = local[6] != null ? Number(local[6]) : 0;
		const x = new Date(y, mo, d, h, mi, sec, 0);
		return Number.isNaN(x.getTime()) ? null : x;
	}
	const x = new Date(s);
	return Number.isNaN(x.getTime()) ? null : x;
}

/** `11:30` when minutes > 0; bare hour when mm=0 (range joins as `11-15h`). */
function formatBookingClock(d: Date, opts?: { withHSuffix?: boolean }): string {
	const h = d.getHours();
	const m = d.getMinutes();
	if (m !== 0) return `${pad2(h)}:${pad2(m)}`;
	return opts?.withHSuffix ? `${h}h` : String(h);
}

/** Calendar + ledger: `11-15h Opp` when both on the hour, else `11:30-15:15 Opp`. */
export function formatBookingEventLabel(booking: any): string {
	const name = String(booking?.OpportunityName || booking?.Name || booking?.Status || '').trim();
	const from = parseDateTimeLocal(booking?.DateTimeFrom);
	const to = parseDateTimeLocal(booking?.DateTimeTo);
	if (from && to) {
		const bothOnHour = from.getMinutes() === 0 && to.getMinutes() === 0;
		const range = bothOnHour
			? `${formatBookingClock(from)}-${formatBookingClock(to, { withHSuffix: true })}`
			: `${formatBookingClock(from)}-${formatBookingClock(to)}`;
		return name ? `${range} ${name}` : range;
	}
	if (from) {
		const start = formatBookingClock(from, { withHSuffix: from.getMinutes() === 0 });
		return name ? `${start} ${name}` : start;
	}
	return name;
}

/** Default search window: today 11:00–15:00 (lunch block). */
export function defaultSearchWindow(now = new Date()): { from: Date; to: Date } {
	const from = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 11, 0, 0);
	const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 15, 0, 0);
	return { from, to };
}

/** Default Hold expiry: now + hours. */
export function defaultHoldUntil(now = new Date(), hours = 72): Date {
	return new Date(now.getTime() + hours * 3600 * 1000);
}

/**
 * Ionic color token from SYS_Status children (env.getStatus('HallBookingStatus')).
 * Color is stored on the status row — do not hardcode palette here.
 */
export function bookingStatusColor(status: string, statusList: any[] = []): string {
	const canonical = canonicalizeHallBookingStatus(status);
	const row = lib.findStatusInList(statusList, canonical) || lib.findStatusInList(statusList, status);
	const token = String(row?.Color || row?.BadgeColor || '').trim();
	return token || 'medium';
}

/** Map legacy Cancelled/Expired/Released → Canceled. */
export function canonicalizeHallBookingStatus(status: string | null | undefined): string {
	const s = String(status || '').trim();
	if (!s) return 'Hold';
	if (['Cancelled', 'Expired', 'Released', 'CANCELED', 'Cancel'].includes(s)) return 'Canceled';
	return s;
}

/** Strikethrough only Canceled (and legacy Cancelled/Expired/Released). */
export function isHallBookingCanceled(status: string): boolean {
	return canonicalizeHallBookingStatus(status) === 'Canceled';
}

/** @deprecated Use isHallBookingCanceled — kept for older imports. */
export function isHallBookingCancelled(status: string): boolean {
	return isHallBookingCanceled(status);
}

/**
 * Popup Status value — normalize legacy terminal → Canceled.
 * Do NOT coerce non-Confirmed → Hold.
 */
export function bookModalStatusValue(status: string | null | undefined): string {
	return canonicalizeHallBookingStatus(status);
}

/** Map ?view= query to FullCalendar resourceTimeline view id. */
export function hallBookingViewFromQuery(view: string | null | undefined): string | null {
	const v = String(view || '').toLowerCase();
	if (v === 'week') return 'resourceTimelineWeek';
	if (v === 'day') return 'resourceTimelineDay';
	if (v === 'month') return 'resourceTimelineMonth';
	return null;
}

/** Parse ?date=yyyy-MM-dd (or datetime-local) for deep-link window — before loadData. */
export function parseHallBookingDeepLinkDate(dateStr: string | null | undefined): Date | null {
	const s = String(dateStr || '').trim();
	if (!s) return null;
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
	if (m) {
		const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
		return Number.isNaN(d.getTime()) ? null : d;
	}
	return parseDateTimeLocal(s);
}

/** Parse ?booking=&idOpportunity= focus ids — apply after data paint (loadedData). */
export function parseHallBookingDeepLinkFocus(qp: { get: (name: string) => string | null }): {
	bookingId: number | null;
	opportunityId: number | null;
} {
	const bid = Number(qp?.get?.('booking'));
	const oid = Number(qp?.get?.('idOpportunity') || qp?.get?.('IDOpportunity'));
	return {
		bookingId: Number.isFinite(bid) && bid > 0 ? bid : null,
		opportunityId: Number.isFinite(oid) && oid > 0 ? oid : null,
	};
}

/** Delta to scroll a parent so `el` sits in the center of the parent's viewport. */
export function scrollDeltaToCenter(
	el: { left: number; top: number; width: number; height: number },
	parent: { left: number; top: number; width: number; height: number }
): { x: number; y: number } {
	return {
		x: el.left + el.width / 2 - (parent.left + parent.width / 2),
		y: el.top + el.height / 2 - (parent.top + parent.height / 2),
	};
}

/** Prefer a laid-out focus chip (skip `[hidden]` / zero-size calendar↔ledger siblings). */
export function pickVisibleFocusElement(nodes: ArrayLike<Element> | null | undefined): HTMLElement | null {
	const list = Array.from(nodes || []) as HTMLElement[];
	return list.find((el) => el.getClientRects?.().length > 0) || null;
}

export function availabilityColor(isAvailable: boolean): string {
	return isAvailable ? 'success' : 'danger';
}

/** showMessage / showPrompt payload: English key string or `{ code, …params }`. */
export type HallBookTranslateMessage = string | { code: string; [key: string]: any };

/** Validate book form values; returns English translate keys. */
export function bookFormErrors(row: {
	IDOpportunity?: any;
	IDHall?: any;
	DateTimeFrom?: any;
	DateTimeTo?: any;
	Status?: string;
	HoldExpiredAt?: any;
}): HallBookTranslateMessage[] {
	const errs: HallBookTranslateMessage[] = [];
	if (!row.IDOpportunity) errs.push('Deal is required');
	if (!row.IDHall) errs.push('Hall is required');
	const from = parseDateTimeLocal(row.DateTimeFrom);
	const to = parseDateTimeLocal(row.DateTimeTo);
	if (!from || !to) errs.push('From and to date/time are required');
	else if (!(to > from)) errs.push('End time must be after start time');
	const status = canonicalizeHallBookingStatus(row.Status || 'Hold');
	if (!(HALL_BOOKING_EDITABLE_STATUSES as readonly string[]).includes(status)) {
		errs.push('Status must be Hold, Submitted, Unapproved, or Confirmed');
	}
	if (status === 'Hold') {
		const hold = parseDateTimeLocal(row.HoldExpiredAt);
		if (!hold) errs.push('Hold until is required');
		else if (hold <= new Date()) errs.push('Hold until must be in the future');
	}
	return errs;
}

/**
 * One event slot in the opp book form.
 * DateTimeFrom/To are full local datetimes; Tables/Guests/Remark/Status belong to the event
 * and are copied to each hall detail on save.
 */
export type HallEventSlotInput = {
	dateTimeFrom?: string;
	dateTimeTo?: string;
	hallIds?: any[];
	tables?: number | null;
	guests?: number | null;
	remark?: string | null;
	status?: string;
	holdExpiredAt?: string | null;
	/** Existing detail Ids keyed by hall Id (edit cluster). */
	hallBookingIds?: Record<string, number>;
	/** @deprecated use dateTimeFrom/dateTimeTo */
	dateKey?: string;
	timeFrom?: string;
	timeTo?: string;
};

/** @deprecated Use HallEventSlotInput */
export type HallDaySlotInput = HallEventSlotInput;

/** Shared group code for multi hall-day rows — backend only, never shown in UI. */
export function newBookingGroupCode(opportunityId: number, now: Date = new Date()): string {
	const id = Number(opportunityId) || 0;
	const stamp =
		`${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}` +
		`${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
	return `OPP-${id}-${stamp}`;
}

/** Resolve slot start/end as Date (prefers full datetime; falls back to dateKey+time). */
export function eventSlotDateTimeRange(s: HallEventSlotInput | null | undefined): { from: Date; to: Date } | null {
	if (!s) return null;
	const fromDirect = parseDateTimeLocal(s.dateTimeFrom);
	const toDirect = parseDateTimeLocal(s.dateTimeTo);
	// Return both sides even when to <= from so callers can distinguish missing vs inverted.
	if (fromDirect && toDirect) return { from: fromDirect, to: toDirect };
	if (s.dateKey || s.timeFrom || s.timeTo) {
		return daySlotDateTimeRange(s.dateKey, s.timeFrom || timeHmFromDateTimeLocal(s.dateTimeFrom), s.timeTo || timeHmFromDateTimeLocal(s.dateTimeTo));
	}
	return null;
}

/**
 * When From moves and To would be ≤ From, keep previous duration (fallback 4h).
 * Used after user edits one datetime field so save does not look like “missing date”.
 */
export function adjustEventSlotToAfterFrom(
	fromValue: string | Date | null | undefined,
	toValue: string | Date | null | undefined,
	prevFromValue?: string | Date | null,
	defaultHours = 4
): string {
	const from = parseDateTimeLocal(fromValue);
	if (!from) return toDateTimeLocalValue(toValue) || '';
	const to = parseDateTimeLocal(toValue);
	const prevFrom = parseDateTimeLocal(prevFromValue);
	if (to && to > from) return toDateTimeLocalValue(to);
	let durationMs = defaultHours * 3600 * 1000;
	if (to && prevFrom && to > prevFrom) durationMs = to.getTime() - prevFrom.getTime();
	return toDateTimeLocalValue(new Date(from.getTime() + durationMs));
}

/** Group key for merging detail rows that share the same event attributes. */
export function hallEventSlotGroupKey(slot: {
	dateTimeFrom?: string;
	dateTimeTo?: string;
	status?: string;
	tables?: number | null;
	guests?: number | null;
	remark?: string | null;
	holdExpiredAt?: string | null;
}): string {
	return [
		String(slot.dateTimeFrom || '').trim(),
		String(slot.dateTimeTo || '').trim(),
		canonicalizeHallBookingStatus(slot.status || 'Hold'),
		slot.tables == null || slot.tables === ('' as any) ? '' : String(Number(slot.tables)),
		slot.guests == null || slot.guests === ('' as any) ? '' : String(Number(slot.guests)),
		String(slot.remark || '').trim(),
		String(slot.holdExpiredAt || '').trim(),
	].join('|');
}

/**
 * Collapse opportunity detail rows → event slots (same datetime + status + counts + remark → one event, multi halls).
 * Skips canceled / terminal rows.
 */
export function groupOppBookingsIntoEventSlots(bookings: any[]): HallEventSlotInput[] {
	const map = new Map<string, HallEventSlotInput>();
	const order: string[] = [];
	const now = new Date();
	(bookings || []).forEach((b) => {
		if (isHallBookingCanceled(b?.Status)) return;
		const status = bookModalStatusValue(b?.Status);
		if (status === 'Hold' && b?.HoldExpiredAt) {
			const exp = parseDateTimeLocal(b.HoldExpiredAt);
			if (exp && exp.getTime() <= now.getTime()) return;
		}
		let dateTimeFrom = toDateTimeLocalValue(b?.DateTimeFrom) || toDateTimeLocalValue(b?.EventDate);
		let dateTimeTo = toDateTimeLocalValue(b?.DateTimeTo) || '';
		if (dateTimeFrom && (!dateTimeTo || !(parseDateTimeLocal(dateTimeTo)! > parseDateTimeLocal(dateTimeFrom)!))) {
			dateTimeTo = adjustEventSlotToAfterFrom(dateTimeFrom, dateTimeTo, dateTimeFrom);
		}
		const tables = b?.Tables == null || b?.Tables === '' ? null : Number(b.Tables);
		const guests = b?.Guests == null || b?.Guests === '' ? null : Number(b.Guests);
		const remark = b?.Remark || '';
		const holdExpiredAt = status === 'Hold' ? toDateTimeLocalValue(b?.HoldExpiredAt) : '';
		const key = hallEventSlotGroupKey({ dateTimeFrom, dateTimeTo, status, tables, guests, remark, holdExpiredAt });
		let slot = map.get(key);
		if (!slot) {
			slot = {
				dateTimeFrom,
				dateTimeTo,
				hallIds: [],
				tables: Number.isFinite(tables as number) ? tables : null,
				guests: Number.isFinite(guests as number) ? guests : null,
				remark,
				status,
				holdExpiredAt,
				hallBookingIds: {},
			};
			map.set(key, slot);
			order.push(key);
		}
		const hallId = Number(b?.IDHall);
		if (Number.isFinite(hallId) && hallId > 0 && !(slot.hallIds || []).includes(hallId)) {
			slot.hallIds = [...(slot.hallIds || []), hallId];
		}
		const bookingId = Number(b?.Id);
		if (Number.isFinite(hallId) && hallId > 0 && Number.isFinite(bookingId) && bookingId > 0) {
			slot.hallBookingIds = { ...(slot.hallBookingIds || {}), [String(hallId)]: bookingId };
		}
	});
	return order
		.map((k) => map.get(k)!)
		.sort((a, b) => String(a.dateTimeFrom || '').localeCompare(String(b.dateTimeFrom || '')));
}

/** Parse `HH:mm` / `H:mm` / datetime-local time tail → { h, m }. */
export function parseTimeHm(value: string | null | undefined): { h: number; m: number } | null {
	const s = String(value || '').trim();
	const m = s.match(/(?:T|^|\s)(\d{1,2}):(\d{2})(?:\D|$)/);
	if (!m) return null;
	const h = Number(m[1]);
	const min = Number(m[2]);
	if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
	return { h, m: min };
}

/** Local Date at dateKey (yyyy-MM-dd) + timeHm. */
export function combineDateAndTime(dateKey: string | null | undefined, timeHm: string | null | undefined): Date | null {
	const key = String(dateKey || '').trim();
	const dm = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
	const tm = parseTimeHm(timeHm);
	if (!dm || !tm) return null;
	const d = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), tm.h, tm.m, 0, 0);
	return Number.isNaN(d.getTime()) ? null : d;
}

/** Same-day window; if to ≤ from treat as overnight (+1 day). */
export function daySlotDateTimeRange(
	dateKey: string | null | undefined,
	timeFrom: string | null | undefined,
	timeTo: string | null | undefined
): { from: Date; to: Date } | null {
	const from = combineDateAndTime(dateKey, timeFrom);
	let to = combineDateAndTime(dateKey, timeTo);
	if (!from || !to) return null;
	if (!(to > from)) {
		to = new Date(to.getTime());
		to.setDate(to.getDate() + 1);
	}
	if (!(to > from)) return null;
	return { from, to };
}

/** Validate opp event-slot form; English translate keys (use `{n}` params). */
export function multiHallDayBookFormErrors(row: {
	IDOpportunity?: any;
	Status?: string;
	HoldExpiredAt?: any;
	slots?: HallEventSlotInput[];
}): HallBookTranslateMessage[] {
	const errs: HallBookTranslateMessage[] = [];
	if (!row.IDOpportunity) errs.push('Deal is required');
	const slots = row.slots || [];
	if (!slots.length) errs.push('Add at least one schedule');
	slots.forEach((s, i) => {
		const n = i + 1;
		const status = canonicalizeHallBookingStatus(s?.status || row.Status || 'Hold');
		const from = parseDateTimeLocal(s?.dateTimeFrom);
		const to = parseDateTimeLocal(s?.dateTimeTo);
		if (!from || !to) errs.push({ code: 'Schedule {n}: from and to date/time are required', n });
		else if (!(to > from)) errs.push({ code: 'Schedule {n}: end must be after start', n });
		if (!(HALL_BOOKING_EDITABLE_STATUSES as readonly string[]).includes(status)) {
			errs.push({ code: 'Schedule {n}: status must be Hold, Submitted, Unapproved, or Confirmed', n });
		}
		if (status === 'Hold') {
			const hold = parseDateTimeLocal(s?.holdExpiredAt ?? row.HoldExpiredAt);
			if (!hold) errs.push({ code: 'Schedule {n}: hold until is required', n });
			else if (hold <= new Date()) errs.push({ code: 'Schedule {n}: hold until must be in the future', n });
		}
		const ids = (s?.hallIds || []).map(Number).filter((id) => Number.isFinite(id) && id > 0);
		if (!ids.length) errs.push({ code: 'Schedule {n}: select at least one hall', n });
	});
	return errs;
}

function slotNullableInt(v: any): number | null {
	if (v === '' || v == null) return null;
	const n = Number(v);
	return Number.isFinite(n) ? n : null;
}

function buildEventBookBodyBase(
	opp: number,
	groupCode: string,
	s: HallEventSlotInput,
	fallback?: { Status?: string; HoldExpiredAt?: string | null; Tables?: number | null; Guests?: number | null; Remark?: string | null }
): any | null {
	const range = eventSlotDateTimeRange(s);
	if (!range || !(range.to > range.from)) return null;
	const status = canonicalizeHallBookingStatus(s.status || fallback?.Status || 'Hold');
	const tables = slotNullableInt(s.tables != null ? s.tables : fallback?.Tables);
	const guests = slotNullableInt(s.guests != null ? s.guests : fallback?.Guests);
	const remark = (s.remark != null ? s.remark : fallback?.Remark) || null;
	const body: any = {
		IDOpportunity: opp,
		DateTimeFrom: toApiDateTimeValue(range.from),
		DateTimeTo: toApiDateTimeValue(range.to),
		Status: status,
		Tables: tables,
		Guests: guests,
		Remark: remark ? String(remark) : null,
		BookingGroupCode: groupCode,
	};
	if (status === 'Hold') {
		const hold = parseDateTimeLocal(s.holdExpiredAt ?? fallback?.HoldExpiredAt);
		if (hold) body.HoldExpiredAt = toApiDateTimeValue(hold);
	}
	return body;
}

/**
 * Explode opp event slots → Book bodies.
 * Existing hall→Id map → one update body per hall; new halls share one insert body (IDHalls).
 */
export function explodeHallDayBookBodies(opts: {
	IDOpportunity: number;
	/** @deprecated header fields — used only as fallback when slot omits them */
	Status?: string;
	HoldExpiredAt?: string | null;
	Tables?: number | null;
	Guests?: number | null;
	Remark?: string | null;
	TimeFrom?: string;
	TimeTo?: string;
	slots: HallEventSlotInput[];
	BookingGroupCode: string;
}): any[] {
	const opp = Number(opts.IDOpportunity);
	const bodies: any[] = [];
	(opts.slots || []).forEach((s) => {
		const hallIds = [...new Set((s.hallIds || []).map(Number).filter((id) => Number.isFinite(id) && id > 0))];
		const base = buildEventBookBodyBase(opp, opts.BookingGroupCode, s, opts);
		if (!hallIds.length || !base) return;
		const idMap = s.hallBookingIds || {};
		const insertHalls: number[] = [];
		hallIds.forEach((hid) => {
			const bid = Number(idMap[String(hid)] ?? idMap[hid as any]);
			if (Number.isFinite(bid) && bid > 0) {
				bodies.push({ ...base, Id: bid, IDHall: hid, IDHalls: [hid] });
			} else {
				insertHalls.push(hid);
			}
		});
		if (insertHalls.length) {
			bodies.push({ ...base, IDHalls: insertHalls });
		}
	});
	return bodies;
}

/** Slot field → Book DirtyFields name. */
/** Status omitted — only Submit / Approve / Disapprove / Cancel APIs change it. */
export const HALL_BOOK_SLOT_DIRTY_KEYS = [
	'DateTimeFrom',
	'DateTimeTo',
	'HoldExpiredAt',
	'Tables',
	'Guests',
	'Remark',
	'IDHalls',
] as const;

export type HallBookSlotDirtyKey = (typeof HALL_BOOK_SLOT_DIRTY_KEYS)[number];

/** True when edit Save should stay disabled (nothing to cancel/patch/insert). */
export function hallBookModalCanSave(opts: {
	busy?: boolean;
	readOnly?: boolean;
	oppLocked?: boolean;
	isEdit?: boolean;
	formDirty?: boolean;
}): boolean {
	if (opts.busy || opts.readOnly || !opts.oppLocked) return false;
	if (opts.isEdit && !opts.formDirty) return false;
	return true;
}

/**
 * One Book POST: CancelIds + Items (Id + DirtyFields for updates; full body for inserts).
 * Only include slots marked dirty (or all slots when !isEdit).
 */
export function buildHallBookBatchPayload(opts: {
	IDOpportunity: number;
	BookingGroupCode: string;
	slots: HallEventSlotInput[];
	slotDirtyFlags: boolean[];
	slotDirtyKeys: string[][];
	loadedBookingIds: number[];
	isEdit: boolean;
}): {
	IDOpportunity: number;
	BookingGroupCode: string;
	ExcludeIds: number[];
	CancelIds: number[];
	Items: any[];
} | null {
	const opp = Number(opts.IDOpportunity);
	if (!Number.isFinite(opp) || opp <= 0) return null;
	const slots = opts.slots || [];
	const excludeIds = keptHallBookingIds(slots);
	const cancelIds = orphanHallBookingIds(opts.loadedBookingIds || [], slots);
	const items: any[] = [];

	slots.forEach((s, i) => {
		const dirty = opts.isEdit ? !!opts.slotDirtyFlags?.[i] : true;
		if (!dirty) return;
		let dirtyKeys = [
			...new Set(
				(opts.isEdit ? opts.slotDirtyKeys?.[i] || [] : [...HALL_BOOK_SLOT_DIRTY_KEYS])
					.map((k) => String(k || '').trim())
					.filter(Boolean)
			),
		];
		// Slot marked dirty but no control keys (e.g. only structural) → full replace for that row.
		if (opts.isEdit && !dirtyKeys.length) dirtyKeys = [...HALL_BOOK_SLOT_DIRTY_KEYS];
		const hallIds = [...new Set((s.hallIds || []).map(Number).filter((id) => Number.isFinite(id) && id > 0))];
		const idMap = s.hallBookingIds || {};
		const insertHalls: number[] = [];
		const patchKeys = dirtyKeys.filter((k) => k !== 'IDHalls');

		hallIds.forEach((hid) => {
			const bid = Number(idMap[String(hid)] ?? idMap[hid as any]);
			if (Number.isFinite(bid) && bid > 0) {
				// Only IDHalls changed → keep existing rows via ExcludeIds; do not full-replace
				// (BE treats empty DirtyFields as full update and would rewrite DateTime*).
				if (!patchKeys.length) return;
				const patch: any = { Id: bid, IDHall: hid, DirtyFields: patchKeys };
				applyDirtySlotFields(patch, s, patchKeys);
				items.push(patch);
			} else {
				insertHalls.push(hid);
			}
		});

		if (insertHalls.length) {
			const base = buildEventBookBodyBase(opp, opts.BookingGroupCode, s);
			if (base) items.push({ ...base, IDHalls: insertHalls });
		}
	});

	if (!items.length && !cancelIds.length) return null;
	return {
		IDOpportunity: opp,
		BookingGroupCode: opts.BookingGroupCode,
		ExcludeIds: excludeIds,
		CancelIds: cancelIds,
		Items: items,
	};
}

function applyDirtySlotFields(target: any, s: HallEventSlotInput, dirtyFields: string[]): void {
	// Empty list = apply nothing (caller should skip the item). Never treat empty as “all fields”
	// — that used to rewrite DateTime* via toISOString and shift the calendar day.
	if (!dirtyFields?.length) return;
	const keys = new Set(dirtyFields.map((k) => String(k || '').toLowerCase()).filter(Boolean));
	const want = (name: string) => keys.has(name.toLowerCase());
	const range = eventSlotDateTimeRange(s);
	if (want('DateTimeFrom') && range) target.DateTimeFrom = toApiDateTimeValue(range.from);
	if (want('DateTimeTo') && range) target.DateTimeTo = toApiDateTimeValue(range.to);
	if (want('Status')) target.Status = canonicalizeHallBookingStatus(s.status || 'Hold');
	if (want('HoldExpiredAt')) {
		const hold = parseDateTimeLocal(s.holdExpiredAt);
		if (hold) target.HoldExpiredAt = toApiDateTimeValue(hold);
		else if (target.Status === 'Hold' || canonicalizeHallBookingStatus(s.status || '') === 'Hold') {
			/* leave undefined — BE validates Hold */
		} else target.HoldExpiredAt = null;
	}
	if (want('Tables')) target.Tables = slotNullableInt(s.tables);
	if (want('Guests')) target.Guests = slotNullableInt(s.guests);
	if (want('Remark')) target.Remark = s.remark ? String(s.remark) : null;
}

/**
 * When editing one booking then expanding to multi halls/days:
 * - keep `Id` on the body that still includes the original hall (and only that hall for BE update path)
 * - other halls/days stay inserts under the same BookingGroupCode
 */
export function attachEditIdToBookBodies(
	bodies: any[],
	editId: number | null | undefined,
	editHallId: number | null | undefined
): any[] {
	const id = Number(editId);
	const hallId = Number(editHallId);
	if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(hallId) || hallId <= 0) return bodies || [];
	const out: any[] = [];
	(bodies || []).forEach((body) => {
		if (body?.Id) {
			out.push(body);
			return;
		}
		const halls = [...new Set((body.IDHalls || []).map(Number).filter((n) => Number.isFinite(n) && n > 0))];
		if (!halls.includes(hallId)) {
			out.push(body);
			return;
		}
		const others = halls.filter((h) => h !== hallId);
		out.push({ ...body, Id: id, IDHall: hallId, IDHalls: [hallId] });
		if (others.length) out.push({ ...body, Id: undefined, IDHall: undefined, IDHalls: others });
	});
	return out;
}

/** Booking Ids present in slots before edit but missing after save → should cancel. */
export function orphanHallBookingIds(loadedIds: number[], slots: HallEventSlotInput[]): number[] {
	const keep = new Set<number>();
	(slots || []).forEach((s) => {
		const halls = new Set((s.hallIds || []).map(Number).filter((n) => Number.isFinite(n) && n > 0));
		Object.keys(s.hallBookingIds || {}).forEach((k) => {
			const hid = Number(k);
			const bid = Number((s.hallBookingIds || {})[k]);
			if (halls.has(hid) && Number.isFinite(bid) && bid > 0) keep.add(bid);
		});
	});
	return [...new Set((loadedIds || []).map(Number).filter((id) => Number.isFinite(id) && id > 0 && !keep.has(id)))];
}

/** Booking Ids still attached to halls in the form (surviving edits). */
export function keptHallBookingIds(slots: HallEventSlotInput[]): number[] {
	const keep = new Set<number>();
	(slots || []).forEach((s) => {
		const halls = new Set((s.hallIds || []).map(Number).filter((n) => Number.isFinite(n) && n > 0));
		Object.keys(s.hallBookingIds || {}).forEach((k) => {
			const hid = Number(k);
			const bid = Number((s.hallBookingIds || {})[k]);
			if (halls.has(hid) && Number.isFinite(bid) && bid > 0) keep.add(bid);
		});
	});
	return [...keep];
}

/** Booking detail Ids attached to one event slot (`hallBookingIds` map). */
export function hallBookingIdsFromSlotMap(map: Record<string, number> | null | undefined): number[] {
	return [
		...new Set(
			Object.values(map || {})
				.map(Number)
				.filter((id) => Number.isFinite(id) && id > 0)
		),
	];
}

/** Show per-schedule trash: saved Hold/Unapproved always; unsaved only when more than one row. */
export function canRemoveHallBookSchedule(opts: {
	readOnly?: boolean;
	slotCount: number;
	savedBookingIds?: number[] | null;
	status?: string | null;
}): boolean {
	if (opts.readOnly) return false;
	const saved = (opts.savedBookingIds || []).length > 0;
	if (saved) return isHallBookingScheduleEditable(opts.status);
	return (opts.slotCount || 0) > 1;
}

/** Toggle one schedule index in the expanded set (sale-order3 cart-line pattern). */
export function toggleExpandedSlotIndex(expandedIndexes: number[], index: number): number[] {
	const i = Number(index);
	if (!Number.isFinite(i) || i < 0) return [...(expandedIndexes || [])];
	const cur = expandedIndexes || [];
	return cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i];
}

/** After removing a schedule at `removed`, drop that index and shift higher ones down. */
export function shiftExpandedSlotIndexesAfterRemove(expandedIndexes: number[], removed: number): number[] {
	const r = Number(removed);
	if (!Number.isFinite(r) || r < 0) return [...(expandedIndexes || [])];
	return (expandedIndexes || [])
		.filter((i) => i !== r)
		.map((i) => (i > r ? i - 1 : i));
}

/** Collapsed item title: hall names (or fallback). */
export function hallScheduleItemTitle(hallNames: string[] | null | undefined, fallback = 'Book schedule'): string {
	const names = (hallNames || []).map((n) => String(n || '').trim()).filter(Boolean);
	return names.length ? names.join(', ') : fallback;
}

/** Collapsed item subtitle: `11-15h · Confirmed` / `11:30-15:15 · Hold`. */
export function hallScheduleItemSubtitle(
	dateTimeFrom: string | Date | null | undefined,
	dateTimeTo: string | Date | null | undefined,
	status?: string | null
): string {
	const range = formatBookingEventLabel({
		OpportunityName: '',
		DateTimeFrom: dateTimeFrom,
		DateTimeTo: dateTimeTo,
	}).trim();
	const st = canonicalizeHallBookingStatus(status || '');
	if (range && st) return `${range} · ${st}`;
	return range || st || '';
}

/** `dd/MM/yyyy HH:mm` wall clock (same style as booking list modal). */
function formatScheduleDateTime(d: Date): string {
	return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function formatYmd(d: Date): string {
	return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatHm(d: Date): string {
	return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** List-card time chip parts — same-day keeps `time` separate so UI can bold it. */
export type HallBookingListTimeChip = {
	label: string;
	sameDay: boolean;
	date?: string;
	time?: string;
};

/**
 * List-card time chip (yyyy-MM-dd).
 * Same day: date `2026-11-07` + time `15:00-21:00` (bold in UI)
 * Cross day: `2026-11-07 22:00 - 2026-11-08 02:00`
 */
export function hallBookingListTimeChip(
	dateTimeFrom: string | Date | null | undefined,
	dateTimeTo: string | Date | null | undefined
): HallBookingListTimeChip | null {
	const from = parseDateTimeLocal(dateTimeFrom);
	const to = parseDateTimeLocal(dateTimeTo);
	if (!from && !to) return null;
	if (from && !to) {
		const label = `${formatYmd(from)} ${formatHm(from)}`;
		return { label, sameDay: false };
	}
	if (!from && to) {
		const label = `${formatYmd(to)} ${formatHm(to)}`;
		return { label, sameDay: false };
	}
	const sameDay =
		from.getFullYear() === to.getFullYear() &&
		from.getMonth() === to.getMonth() &&
		from.getDate() === to.getDate();
	if (sameDay) {
		const date = formatYmd(from);
		const time = `${formatHm(from)}-${formatHm(to)}`;
		return { label: `${date} ${time}`, sameDay: true, date, time };
	}
	const label = `${formatYmd(from)} ${formatHm(from)} - ${formatYmd(to)} ${formatHm(to)}`;
	return { label, sameDay: false };
}

/** @deprecated Prefer hallBookingListTimeChip — kept for string-only callers. */
export function hallBookingListTimeChipLabel(
	dateTimeFrom: string | Date | null | undefined,
	dateTimeTo: string | Date | null | undefined
): string {
	return hallBookingListTimeChip(dateTimeFrom, dateTimeTo)?.label || '';
}

/**
 * Collapsed ion-item when-label: full date+time so it stands alone (not calendar HH-HHh).
 * Same day: `07/11/2026 11:00 – 15:00`
 * Cross day: `07/11/2026 22:00 – 08/11/2026 02:00`
 */
export function hallScheduleItemWhenLabel(
	dateTimeFrom: string | Date | null | undefined,
	dateTimeTo: string | Date | null | undefined
): string {
	const from = parseDateTimeLocal(dateTimeFrom);
	const to = parseDateTimeLocal(dateTimeTo);
	if (!from && !to) return '';
	if (from && !to) return formatScheduleDateTime(from);
	if (!from && to) return formatScheduleDateTime(to);
	const sameDay =
		from.getFullYear() === to.getFullYear() &&
		from.getMonth() === to.getMonth() &&
		from.getDate() === to.getDate();
	if (sameDay) {
		return `${formatScheduleDateTime(from)} – ${pad2(to.getHours())}:${pad2(to.getMinutes())}`;
	}
	return `${formatScheduleDateTime(from)} – ${formatScheduleDateTime(to)}`;
}

/** @deprecated Prefer hallScheduleItemWhenLabel — date alone is incomplete on ion-item. */
export function hallScheduleItemDateLabel(
	dateTimeFrom: string | Date | null | undefined,
	dateTimeTo: string | Date | null | undefined
): string {
	const when = hallScheduleItemWhenLabel(dateTimeFrom, dateTimeTo);
	return when.split(' – ')[0]?.split(' ')[0] || '';
}

/** @deprecated Prefer hallScheduleItemWhenLabel — clock-only has no meaning off calendar. */
export function hallScheduleItemTimeLabel(
	dateTimeFrom: string | Date | null | undefined,
	dateTimeTo: string | Date | null | undefined
): string {
	const from = parseDateTimeLocal(dateTimeFrom);
	const to = parseDateTimeLocal(dateTimeTo);
	if (!from || !to) return '';
	return `${pad2(from.getHours())}:${pad2(from.getMinutes())} – ${pad2(to.getHours())}:${pad2(to.getMinutes())}`;
}

/**
 * Same-hall overlapping ranges across event slots in one form (half-open: touching ends OK).
 * English translate keys (`{n}` / `{m}`).
 */
export function scheduleHallOverlapErrors(slots: HallEventSlotInput[]): HallBookTranslateMessage[] {
	const errs: HallBookTranslateMessage[] = [];
	const rows: { index: number; hallId: number; from: Date; to: Date }[] = [];
	(slots || []).forEach((s, i) => {
		const range = eventSlotDateTimeRange(s);
		if (!range || !(range.to > range.from)) return;
		(s.hallIds || []).map(Number).forEach((hallId) => {
			if (!Number.isFinite(hallId) || hallId <= 0) return;
			rows.push({ index: i + 1, hallId, from: range.from, to: range.to });
		});
	});
	for (let a = 0; a < rows.length; a++) {
		for (let b = a + 1; b < rows.length; b++) {
			if (rows[a].hallId !== rows[b].hallId) continue;
			if (rows[a].from < rows[b].to && rows[b].from < rows[a].to) {
				errs.push({
					code: 'Schedule {n} and {m}: hall time ranges overlap',
					n: rows[a].index,
					m: rows[b].index,
				});
			}
		}
	}
	return errs;
}

/** HH:mm from datetime-local / Date. */
export function timeHmFromDateTimeLocal(value: string | Date | null | undefined): string {
	if (value instanceof Date && !Number.isNaN(value.getTime())) {
		return `${pad2(value.getHours())}:${pad2(value.getMinutes())}`;
	}
	const tm = parseTimeHm(String(value || ''));
	return tm ? `${pad2(tm.h)}:${pad2(tm.m)}` : '';
}

/** yyyy-MM-dd from datetime-local / Date. */
export function dateKeyFromDateTimeLocal(value: string | Date | null | undefined): string {
	if (value instanceof Date && !Number.isNaN(value.getTime())) {
		return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
	}
	const s = String(value || '').trim();
	const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
	return m ? m[1] : '';
}

/** Sort halls: available first, then by Floor, Name. */
export function sortAvailabilityRows(rows: any[]): any[] {
	return [...(rows || [])].sort((a, b) => {
		const av = (b.IsAvailable ? 1 : 0) - (a.IsAvailable ? 1 : 0);
		if (av) return av;
		const f = String(a.Floor || '').localeCompare(String(b.Floor || ''), undefined, { numeric: true });
		if (f) return f;
		return String(a.Name || '').localeCompare(String(b.Name || ''));
	});
}

export type TimePreset = 'lunch' | 'dinner' | 'fullday';

/** Quick window presets for a calendar day (local). */
export function presetWindow(day: Date, preset: TimePreset): { from: Date; to: Date } {
	const y = day.getFullYear();
	const m = day.getMonth();
	const d = day.getDate();
	if (preset === 'dinner') {
		return { from: new Date(y, m, d, 17, 0, 0), to: new Date(y, m, d, 22, 0, 0) };
	}
	if (preset === 'fullday') {
		return { from: new Date(y, m, d, 8, 0, 0), to: new Date(y, m, d, 23, 0, 0) };
	}
	return { from: new Date(y, m, d, 11, 0, 0), to: new Date(y, m, d, 15, 0, 0) };
}

export function countAvailable(rows: { IsAvailable?: boolean }[]): { free: number; busy: number; total: number } {
	const list = rows || [];
	const free = list.filter((r) => r.IsAvailable).length;
	return { free, busy: list.length - free, total: list.length };
}

export interface TimelineBlock {
	Id: number;
	Status: string;
	label: string;
	leftPct: number;
	widthPct: number;
	DateTimeFrom: any;
	DateTimeTo: any;
	raw: any;
}

/** Position booking blocks inside a window as % left/width for a timeline strip. */
export function timelineBlocks(overlaps: any[], windowFrom: Date | string, windowTo: Date | string): TimelineBlock[] {
	const from = parseDateTimeLocal(windowFrom);
	const to = parseDateTimeLocal(windowTo);
	if (!from || !to || !(to > from)) return [];
	const span = to.getTime() - from.getTime();
	return (overlaps || [])
		.map((b) => {
			const bf = parseDateTimeLocal(b.DateTimeFrom);
			const bt = parseDateTimeLocal(b.DateTimeTo);
			if (!bf || !bt) return null;
			const start = Math.max(bf.getTime(), from.getTime());
			const end = Math.min(bt.getTime(), to.getTime());
			if (end <= start) return null;
			const leftPct = ((start - from.getTime()) / span) * 100;
			const widthPct = ((end - start) / span) * 100;
			return {
				Id: b.Id,
				Status: b.Status,
				label: b.OpportunityName || b.Name || b.Status,
				leftPct: Math.max(0, Math.min(100, leftPct)),
				widthPct: Math.max(1.5, Math.min(100, widthPct)),
				DateTimeFrom: b.DateTimeFrom,
				DateTimeTo: b.DateTimeTo,
				raw: b,
			} as TimelineBlock;
		})
		.filter(Boolean) as TimelineBlock[];
}

/** Hour labels across the window (for the timeline header). */
export function timelineHourMarks(windowFrom: Date | string, windowTo: Date | string, maxMarks = 8): { label: string; leftPct: number }[] {
	const from = parseDateTimeLocal(windowFrom);
	const to = parseDateTimeLocal(windowTo);
	if (!from || !to || !(to > from)) return [];
	const span = to.getTime() - from.getTime();
	const hours = Math.max(1, Math.ceil(span / 3600000));
	const step = Math.max(1, Math.ceil(hours / maxMarks));
	const marks: { label: string; leftPct: number }[] = [];
	for (let h = 0; h <= hours; h += step) {
		const t = new Date(from.getTime() + h * 3600000);
		if (t > to) break;
		marks.push({
			label: `${pad2(t.getHours())}:${pad2(t.getMinutes())}`,
			leftPct: ((t.getTime() - from.getTime()) / span) * 100,
		});
	}
	return marks;
}

export function filterAvailableOnly(rows: any[], onlyAvailable: boolean): any[] {
	if (!onlyAvailable) return rows || [];
	return (rows || []).filter((r) => r.IsAvailable);
}

export type BookableHallOption = {
	Id: number;
	Name: string;
	IDBranch?: number;
	Floor?: string;
	HallKind?: string;
	nodeType: 'hall' | 'line';
};

/**
 * Select options for the book modal: bookable leaves only
 * (hall without lines, or each line under a hall-with-lines).
 */
export function bookableHallSelectOptions(halls: any[], lines: any[]): BookableHallOption[] {
	const linesByParent = new Map<number, any[]>();
	(lines || []).forEach((l) => {
		const p = Number(l.IDParent);
		if (!linesByParent.has(p)) linesByParent.set(p, []);
		linesByParent.get(p)!.push(l);
	});
	const out: BookableHallOption[] = [];
	(halls || []).forEach((h) => {
		const kids = (linesByParent.get(Number(h.Id)) || []).slice().sort(
			(a, b) => (Number(a.LineNo) || 0) - (Number(b.LineNo) || 0) || String(a.Name || '').localeCompare(String(b.Name || ''))
		);
		if (!kids.length) {
			out.push({
				Id: Number(h.Id),
				Name: String(h.Name || h.Code || h.Id),
				IDBranch: h.IDBranch,
				Floor: h.Floor,
				HallKind: h.HallKind,
				nodeType: 'hall',
			});
			return;
		}
		const hallName = String(h.Name || h.Code || h.Id);
		kids.forEach((l) => {
			out.push({
				Id: Number(l.Id),
				Name: `${hallName} / ${l.Name || l.Code || l.Id}`,
				IDBranch: l.IDBranch ?? h.IDBranch,
				Floor: h.Floor,
				HallKind: h.HallKind,
				nodeType: 'line',
			});
		});
	});
	return out;
}

/** Statuses where `toolbarCommandRules.CRM_HallBooking` enables Show{Submit|Approve|…}. Config-driven — edit the matrix, not this. */
export function hallBookingStatusesForCommand(btn: 'Submit' | 'Approve' | 'Disapprove' | 'Cancel' | 'Delete'): string[] {
	const rules = toolbarCommandRules.getRules('CRM_HallBooking') || [];
	const key = `Show${btn}`;
	return rules.filter((r: any) => (r.ShowBtns || []).includes(key)).map((r: any) => String(r.Status));
}

/**
 * Detail / book-modal footer + toolbar Show* from `toolbarCommandRules.CRM_HallBooking`.
 * Delete → GenCode soft-delete (IsDeleted). Cancel → Cancel API when matrix enables ShowCancel.
 */
export function hallBookingDetailActionFlags(opts: {
	status?: string | null;
	bookingId?: number | null;
	canSubmit?: boolean;
	canApprove?: boolean;
	canCancel?: boolean;
	canDelete?: boolean;
	hasSavedBooking?: boolean;
}): {
	showSubmit: boolean;
	showApprove: boolean;
	showDisapprove: boolean;
	showCancel: boolean;
	showDelete: boolean;
} {
	const id = Number(opts.bookingId || 0);
	const hasId = Number.isFinite(id) && id > 0;
	const st = canonicalizeHallBookingStatus(opts.status || '');
	const allow = (btn: 'Submit' | 'Approve' | 'Disapprove' | 'Cancel' | 'Delete') =>
		hasId && hallBookingStatusesForCommand(btn).includes(st);
	return {
		showSubmit: allow('Submit') && !!opts.canSubmit,
		showApprove: allow('Approve') && !!opts.canApprove,
		showDisapprove: allow('Disapprove') && !!opts.canApprove,
		showCancel: allow('Cancel') && (opts.canCancel != null ? !!opts.canCancel : true),
		showDelete: allow('Delete') && !!opts.canDelete,
	};
}

export type HallBookingGroupSlotRef = {
	status?: string | null;
	bookingIds?: number[] | null;
	/** Hall display names for actionConfirm (not deal/opportunity name). */
	hallNames?: string[] | null;
};

/**
 * Popup with mixed-status group: show a command if ANY saved row qualifies (OR, not intersection).
 */
export function hallBookingGroupActionFlags(opts: {
	slots?: HallBookingGroupSlotRef[] | null;
	canSubmit?: boolean;
	canApprove?: boolean;
	canCancel?: boolean;
	canDelete?: boolean;
}): {
	showSubmit: boolean;
	showApprove: boolean;
	showDisapprove: boolean;
	showCancel: boolean;
	showDelete: boolean;
} {
	const slots = opts.slots || [];
	let showSubmit = false;
	let showApprove = false;
	let showDisapprove = false;
	let showCancel = false;
	let showDelete = false;
	slots.forEach((slot) => {
		const ids = (slot.bookingIds || []).map(Number).filter((id) => Number.isFinite(id) && id > 0);
		if (!ids.length) return;
		const f = hallBookingDetailActionFlags({
			status: slot.status,
			bookingId: ids[0],
			canSubmit: opts.canSubmit,
			canApprove: opts.canApprove,
			canCancel: opts.canCancel,
			canDelete: opts.canDelete,
			hasSavedBooking: true,
		});
		if (f.showSubmit) showSubmit = true;
		if (f.showApprove) showApprove = true;
		if (f.showDisapprove) showDisapprove = true;
		if (f.showCancel) showCancel = true;
		if (f.showDelete) showDelete = true;
	});
	return { showSubmit, showApprove, showDisapprove, showCancel, showDelete };
}

/** Ids in the group that match Submit / Approve / Disapprove / Cancel / Delete per toolbar matrix. */
export function hallBookingIdsForGroupAction(
	slots: HallBookingGroupSlotRef[] | null | undefined,
	action: 'submit' | 'approve' | 'disapprove' | 'cancel' | 'delete'
): number[] {
	const btn: Record<typeof action, 'Submit' | 'Approve' | 'Disapprove' | 'Cancel' | 'Delete'> = {
		submit: 'Submit',
		approve: 'Approve',
		disapprove: 'Disapprove',
		cancel: 'Cancel',
		delete: 'Delete',
	};
	const want = hallBookingStatusesForCommand(btn[action]);
	const out: number[] = [];
	(slots || []).forEach((slot) => {
		const st = canonicalizeHallBookingStatus(slot?.status || '');
		if (!want.includes(st)) return;
		(slot.bookingIds || []).forEach((id) => {
			const n = Number(id);
			if (Number.isFinite(n) && n > 0) out.push(n);
		});
	});
	return [...new Set(out)];
}

/**
 * Confirm prompt value for Submit / Approve / Disapprove: hall names for matching rows.
 * Deal/opportunity name is not meaningful on these buttons.
 */
export function hallBookingActionConfirmLabel(
	slots: HallBookingGroupSlotRef[] | null | undefined,
	action: 'submit' | 'approve' | 'disapprove' | 'cancel' | 'delete',
	fallback = 'Book schedule'
): string {
	const idSet = new Set(hallBookingIdsForGroupAction(slots, action));
	const names: string[] = [];
	(slots || []).forEach((slot) => {
		const ids = (slot.bookingIds || []).map(Number).filter((id) => Number.isFinite(id) && id > 0);
		if (!ids.some((id) => idSet.has(id))) return;
		(slot.hallNames || []).forEach((n) => {
			const t = String(n || '').trim();
			if (t && !names.includes(t)) names.push(t);
		});
	});
	return hallScheduleItemTitle(names, fallback);
}

/** Schedule rows editable only while Hold / Unapproved (PO Draft/Unapproved pattern). */
export function isHallBookingScheduleEditable(status: string | null | undefined): boolean {
	const st = canonicalizeHallBookingStatus(status || '');
	return st === 'Hold' || st === 'Unapproved';
}

/** Seed create-book modal with deal from deep-link / deal-detail (`?idOpportunity=`). */
export function hallBookingCreateSeedFromOpportunity(opts: {
	opportunityId?: number | null;
	opportunityName?: string | null;
	opportunityCode?: string | null;
}): { IDOpportunity: number; OpportunityName?: string; OpportunityCode?: string } | null {
	const id = Number(opts.opportunityId || 0);
	if (!Number.isFinite(id) || id <= 0) return null;
	const seed: { IDOpportunity: number; OpportunityName?: string; OpportunityCode?: string } = { IDOpportunity: id };
	const name = String(opts.opportunityName || '').trim();
	const code = String(opts.opportunityCode || '').trim();
	if (name) seed.OpportunityName = name;
	if (code) seed.OpportunityCode = code;
	return seed;
}

/**
 * Calendar/ledger create while deep-linked to a deal: append a new schedule
 * (existing slots stay collapsed; only the new row expands).
 */
export function shouldAppendNewHallBookingSlot(opts: {
	bookingId?: number | null;
	opportunityId?: number | null;
	hasHall?: boolean;
	hasTimeRange?: boolean;
}): boolean {
	const bookingId = Number(opts.bookingId || 0);
	if (Number.isFinite(bookingId) && bookingId > 0) return false;
	const oppId = Number(opts.opportunityId || 0);
	if (!Number.isFinite(oppId) || oppId <= 0) return false;
	return !!(opts.hasHall || opts.hasTimeRange);
}

/** Which schedule rows start expanded in the book modal. */
export function hallBookModalExpandedIndexes(opts: {
	slotCount: number;
	appendNewSlot?: boolean;
	isEdit?: boolean;
}): number[] {
	const n = Number(opts.slotCount || 0);
	if (!Number.isFinite(n) || n <= 0) return [];
	if (opts.appendNewSlot) return [n - 1];
	if (n === 1) return [0];
	if (opts.isEdit) return [];
	return [0];
}

/** Toolbar badge: count Submitted rows only when the user can approve. */
export function countPendingApprovalBookings(rows: any[] | null | undefined, canApprove: boolean): number {
	if (!canApprove) return 0;
	return (rows || []).filter((b) => canonicalizeHallBookingStatus(b?.Status) === HALL_BOOKING_PENDING_APPROVAL_STATUS).length;
}

/**
 * List popup default Status filter: Submitted when there is at least one chờ duyệt, else All.
 * `pendingCount` = Submitted rows in the list (not gated by canApprove).
 */
export function defaultHallBookingListStatusSegment(pendingCount: number): string {
	return Number(pendingCount) > 0 ? HALL_BOOKING_PENDING_APPROVAL_STATUS : 'All';
}

/** Filter booking rows by status segment (`All` = no filter). */
export function filterBookingsByStatusSegment(rows: any[] | null | undefined, segment: string | null | undefined): any[] {
	const list = rows || [];
	const seg = String(segment || 'All').trim();
	if (!seg || seg === 'All') return [...list];
	const want = canonicalizeHallBookingStatus(seg);
	return list.filter((b) => canonicalizeHallBookingStatus(b?.Status) === want);
}

/** Per-status counts for segment labels (`All` + each Code). */
export function hallBookingStatusSegmentCounts(rows: any[] | null | undefined, statusCodes: string[] = []): Record<string, number> {
	const counts: Record<string, number> = { All: (rows || []).length };
	for (const code of statusCodes) {
		counts[code] = 0;
	}
	for (const b of rows || []) {
		const st = canonicalizeHallBookingStatus(b?.Status);
		counts[st] = (counts[st] || 0) + 1;
	}
	return counts;
}
