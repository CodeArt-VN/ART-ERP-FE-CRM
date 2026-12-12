import {
	attachEditIdToBookBodies,
	availabilityColor,
	bookableHallSelectOptions,
	bookFormErrors,
	bookingStatusColor,
	bookModalStatusValue,
	buildHallBookBatchPayload,
	combineDateAndTime,
	countAvailable,
	countPendingApprovalBookings,
	defaultHallBookingListStatusSegment,
	filterBookingsByStatusSegment,
	hallBookingStatusSegmentCounts,
	hallBookingListTimeChip,
	hallBookingListTimeChipLabel,
	dateKeyFromDateTimeLocal,
	daySlotDateTimeRange,
	defaultHoldUntil,
	defaultSearchWindow,
	explodeHallDayBookBodies,
	filterAvailableOnly,
	formatBookingEventLabel,
	groupOppBookingsIntoEventSlots,
	hallBookModalCanSave,
	canRemoveHallBookSchedule,
	hallBookingStatusesForCommand,
	hallBookingCreateSeedFromOpportunity,
	hallBookingActionConfirmLabel,
	hallBookingDetailActionFlags,
	hallBookingGroupActionFlags,
	hallBookingIdsForGroupAction,
	hallBookingIdsFromSlotMap,
	isHallBookingScheduleEditable,
	hallBookModalExpandedIndexes,
	hallBookingViewFromQuery,
	shouldAppendNewHallBookingSlot,
	toApiDateTimeValue,
	parseHallBookingDeepLinkDate,
	parseHallBookingDeepLinkFocus,
	isHallBookingCanceled,
	multiHallDayBookFormErrors,
	newBookingGroupCode,
	orphanHallBookingIds,
	scheduleHallOverlapErrors,
	adjustEventSlotToAfterFrom,
	hallScheduleItemDateLabel,
	hallScheduleItemSubtitle,
	hallScheduleItemTimeLabel,
	hallScheduleItemTitle,
	hallScheduleItemWhenLabel,
	parseDateTimeLocal,
	shiftExpandedSlotIndexesAfterRemove,
	toggleExpandedSlotIndex,
	pickVisibleFocusElement,
	presetWindow,
	scrollDeltaToCenter,
	sortAvailabilityRows,
	timeHmFromDateTimeLocal,
	timelineBlocks,
	toDateTimeLocalValue,
} from './hall-booking.util';

const hallStatusList = [
	{ Code: 'Hold', Name: 'Hold', Color: 'warning' },
	{ Code: 'Submitted', Name: 'Submitted', Color: 'primary' },
	{ Code: 'Unapproved', Name: 'Unapproved', Color: 'warning' },
	{ Code: 'Confirmed', Name: 'Confirmed', Color: 'success' },
	{ Code: 'Canceled', Name: 'Canceled', Color: 'medium' },
];

describe('hall-booking.util', () => {
	it('formatBookingEventLabel uses HH-HHh when mm=0 else HH:mm', () => {
		expect(
			formatBookingEventLabel({
				OpportunityName: 'Wedding',
				DateTimeFrom: '2026-11-25T11:00:00',
				DateTimeTo: '2026-11-25T15:00:00',
			})
		).toBe('11-15h Wedding');
		expect(
			formatBookingEventLabel({
				OpportunityName: 'Party',
				DateTimeFrom: '2026-11-25T11:30:00',
				DateTimeTo: '2026-11-25T15:15:00',
			})
		).toBe('11:30-15:15 Party');
		expect(formatBookingEventLabel({ Name: 'Only name' })).toBe('Only name');
	});

	it('toDateTimeLocalValue / parseDateTimeLocal round-trip', () => {
		const d = new Date(2026, 11, 1, 11, 30, 0);
		const s = toDateTimeLocalValue(d);
		expect(s).toBe('2026-12-01T11:30');
		const back = parseDateTimeLocal(s);
		expect(back?.getFullYear()).toBe(2026);
		expect(back?.getHours()).toBe(11);
	});

	it('defaultSearchWindow is today 11–15', () => {
		const now = new Date(2026, 10, 22, 9, 0, 0);
		const w = defaultSearchWindow(now);
		expect(w.from.getHours()).toBe(11);
		expect(w.to.getHours()).toBe(15);
	});

	it('defaultHoldUntil adds hours', () => {
		const now = new Date(2026, 10, 22, 12, 0, 0);
		expect(defaultHoldUntil(now, 72).getTime()).toBe(now.getTime() + 72 * 3600 * 1000);
	});

	it('bookFormErrors requires Opp, hall, range, hold until', () => {
		expect(bookFormErrors({})).toContain('Deal is required');
		const ok = bookFormErrors({
			IDOpportunity: 1,
			IDHall: 2,
			DateTimeFrom: '2026-12-01T11:00',
			DateTimeTo: '2026-12-01T15:00',
			Status: 'Hold',
			HoldExpiredAt: toDateTimeLocalValue(defaultHoldUntil()),
		});
		expect(ok).toEqual([]);
	});

	it('explodeHallDayBookBodies uses per-event datetimes/tables and expands edit Ids', () => {
		const now = new Date(2026, 10, 25, 12, 0, 0);
		const group = newBookingGroupCode(99, now);
		expect(group).toBe('OPP-99-20261125120000');
		const bodies = explodeHallDayBookBodies({
			IDOpportunity: 99,
			BookingGroupCode: group,
			slots: [
				{
					dateTimeFrom: '2026-11-25T14:00',
					dateTimeTo: '2026-11-25T18:00',
					hallIds: [1, 2],
					tables: 10,
					guests: 100,
					remark: 'afternoon',
					status: 'Confirmed',
					hallBookingIds: { '1': 501 },
				},
				{
					dateTimeFrom: '2026-11-26T09:00',
					dateTimeTo: '2026-11-26T21:00',
					hallIds: [3],
					tables: 20,
					guests: 200,
					remark: 'full day',
					status: 'Hold',
					holdExpiredAt: toDateTimeLocalValue(defaultHoldUntil(now)),
				},
			],
		});
		expect(bodies.length).toBe(3);
		expect(bodies[0]).toEqual(
			jasmine.objectContaining({ Id: 501, IDHall: 1, IDHalls: [1], Tables: 10, Guests: 100, Remark: 'afternoon', Status: 'Confirmed' })
		);
		expect(bodies[1]).toEqual(jasmine.objectContaining({ IDHalls: [2], Tables: 10, Remark: 'afternoon' }));
		expect(bodies[1].Id).toBeUndefined();
		expect(bodies[2]).toEqual(jasmine.objectContaining({ IDHalls: [3], Tables: 20, Guests: 200, Status: 'Hold' }));
		expect(bodies[0].DateTimeFrom).toBe('2026-11-25T14:00:00');
		expect(bodies[0].DateTimeTo).toBe('2026-11-25T18:00:00');
		expect(String(bodies[0].DateTimeFrom).includes('Z')).toBe(false);
		expect(dateKeyFromDateTimeLocal(bodies[0].DateTimeFrom)).toBe('2026-11-25');
		expect(timeHmFromDateTimeLocal(bodies[0].DateTimeFrom)).toBe('14:00');
		expect(timeHmFromDateTimeLocal(bodies[2].DateTimeFrom)).toBe('09:00');
		expect(bodies.every((b) => b.BookingGroupCode === group)).toBe(true);
		const range = daySlotDateTimeRange('2026-11-26', '17:00', '01:00');
		expect(range?.from.getDate()).toBe(26);
		expect(range?.to.getDate()).toBe(27);
	});

	it('multiHallDayBookFormErrors requires per-event halls and datetimes', () => {
		expect(
			multiHallDayBookFormErrors({
				IDOpportunity: 1,
				slots: [{ dateTimeFrom: '2026-11-25T11:00', dateTimeTo: '2026-11-25T15:00', status: 'Confirmed', hallIds: [] }],
			})
		).toContain(jasmine.objectContaining({ code: 'Schedule {n}: select at least one hall', n: 1 }));
		expect(
			multiHallDayBookFormErrors({
				IDOpportunity: 1,
				slots: [{ hallIds: [1], status: 'Confirmed' }],
			})
		).toContain(jasmine.objectContaining({ code: 'Schedule {n}: from and to date/time are required', n: 1 }));
	});

	it('groupOppBookingsIntoEventSlots merges same event attrs into multi halls', () => {
		const slots = groupOppBookingsIntoEventSlots([
			{
				Id: 1,
				IDHall: 10,
				DateTimeFrom: '2026-11-25T14:00:00',
				DateTimeTo: '2026-11-25T18:00:00',
				Status: 'Confirmed',
				Tables: 5,
				Guests: 50,
				Remark: 'D1',
			},
			{
				Id: 2,
				IDHall: 20,
				DateTimeFrom: '2026-11-25T14:00:00',
				DateTimeTo: '2026-11-25T18:00:00',
				Status: 'Confirmed',
				Tables: 5,
				Guests: 50,
				Remark: 'D1',
			},
			{
				Id: 3,
				IDHall: 30,
				DateTimeFrom: '2026-11-26T09:00:00',
				DateTimeTo: '2026-11-26T12:00:00',
				Status: 'Hold',
				Tables: 8,
				Guests: 80,
				Remark: 'D2',
				HoldExpiredAt: defaultHoldUntil(new Date(Date.now() + 24 * 3600 * 1000)),
			},
			{ Id: 9, IDHall: 99, DateTimeFrom: '2026-11-20T10:00:00', DateTimeTo: '2026-11-20T12:00:00', Status: 'Canceled' },
		]);
		expect(slots.length).toBe(2);
		expect(slots[0].hallIds).toEqual([10, 20]);
		expect(slots[0].hallBookingIds).toEqual({ '10': 1, '20': 2 });
		expect(slots[0].dateTimeFrom).toContain('2026-11-25T14:00');
		expect(slots[1].hallIds).toEqual([30]);
		expect(slots[1].tables).toBe(8);
		expect(slots[1].remark).toBe('D2');
	});

	it('orphanHallBookingIds returns removed detail ids', () => {
		expect(
			orphanHallBookingIds([1, 2, 3], [
				{ hallIds: [10], hallBookingIds: { '10': 1 } },
				{ hallIds: [20], hallBookingIds: { '20': 2, '30': 3 } },
			])
		).toEqual([3]);
	});

	it('scheduleHallOverlapErrors flags same-hall overlapping schedules', () => {
		expect(
			scheduleHallOverlapErrors([
				{ dateTimeFrom: '2026-11-07T10:00', dateTimeTo: '2026-11-07T14:00', hallIds: [7] },
				{ dateTimeFrom: '2026-11-07T14:00', dateTimeTo: '2026-11-07T18:00', hallIds: [7] },
			])
		).toEqual([]);
		expect(
			scheduleHallOverlapErrors([
				{ dateTimeFrom: '2026-11-07T10:00', dateTimeTo: '2026-11-07T15:00', hallIds: [7, 8] },
				{ dateTimeFrom: '2026-11-07T14:00', dateTimeTo: '2026-11-07T18:00', hallIds: [7] },
			])
		).toContain(jasmine.objectContaining({ code: 'Schedule {n} and {m}: hall time ranges overlap', n: 1, m: 2 }));
	});

	it('adjustEventSlotToAfterFrom keeps duration when From moves past To', () => {
		expect(adjustEventSlotToAfterFrom('2026-11-08T11:00', '2026-11-07T15:00', '2026-11-07T11:00')).toBe('2026-11-08T15:00');
		expect(adjustEventSlotToAfterFrom('2026-11-07T11:00', '2026-11-07T15:00')).toBe('2026-11-07T15:00');
	});

	it('toggleExpandedSlotIndex / shiftExpandedSlotIndexesAfterRemove', () => {
		expect(toggleExpandedSlotIndex([], 0)).toEqual([0]);
		expect(toggleExpandedSlotIndex([0, 2], 0)).toEqual([2]);
		expect(shiftExpandedSlotIndexesAfterRemove([0, 2, 3], 2)).toEqual([0, 2]);
		expect(shiftExpandedSlotIndexesAfterRemove([1, 2], 0)).toEqual([0, 1]);
	});

	it('hallScheduleItemTitle / subtitle for collapsed cart-like rows', () => {
		expect(hallScheduleItemTitle(['Pearl', 'Ruby'])).toBe('Pearl, Ruby');
		expect(hallScheduleItemTitle([])).toBe('Book schedule');
		expect(hallScheduleItemSubtitle('2026-11-07T11:00', '2026-11-07T15:00', 'Confirmed')).toBe('11-15h · Confirmed');
	});

	it('hallScheduleItemWhenLabel shows full date+time (not calendar HH-HHh)', () => {
		expect(hallScheduleItemWhenLabel('2026-11-07T11:00', '2026-11-07T15:00')).toBe('07/11/2026 11:00 – 15:00');
		expect(hallScheduleItemWhenLabel('2026-11-07T22:00', '2026-11-08T02:00')).toBe(
			'07/11/2026 22:00 – 08/11/2026 02:00'
		);
		expect(hallScheduleItemWhenLabel('2026-11-07T11:30', '2026-11-07T15:15')).toBe('07/11/2026 11:30 – 15:15');
		expect(hallScheduleItemDateLabel('2026-11-07T11:00', '2026-11-07T15:00')).toBe('07/11/2026');
		expect(hallScheduleItemTimeLabel('2026-11-07T11:00', '2026-11-07T15:00')).toBe('11:00 – 15:00');
	});

	it('hallBookModalCanSave blocks pristine edit', () => {
		expect(hallBookModalCanSave({ busy: false, readOnly: false, oppLocked: true, isEdit: true, formDirty: false })).toBe(
			false
		);
		expect(hallBookModalCanSave({ busy: false, readOnly: false, oppLocked: true, isEdit: true, formDirty: true })).toBe(
			true
		);
		expect(hallBookModalCanSave({ busy: false, readOnly: false, oppLocked: true, isEdit: false, formDirty: false })).toBe(
			true
		);
	});

	it('buildHallBookBatchPayload sends one Items list with Id + DirtyFields only', () => {
		const payload = buildHallBookBatchPayload({
			IDOpportunity: 5666,
			BookingGroupCode: 'G1',
			isEdit: true,
			loadedBookingIds: [2578, 2579],
			slotDirtyFlags: [true, false],
			slotDirtyKeys: [['Guests'], []],
			slots: [
				{
					dateTimeFrom: '2026-11-04T17:00',
					dateTimeTo: '2026-11-05T21:00',
					status: 'Confirmed',
					guests: 200,
					hallIds: [7],
					hallBookingIds: { '7': 2578 },
				},
				{
					dateTimeFrom: '2026-11-06T17:00',
					dateTimeTo: '2026-11-06T21:00',
					status: 'Confirmed',
					guests: 100,
					hallIds: [8],
					hallBookingIds: { '8': 2579 },
				},
			],
		});
		expect(payload).toBeTruthy();
		expect(payload!.CancelIds).toEqual([]);
		expect(payload!.Items.length).toBe(1);
		expect(payload!.Items[0].Id).toBe(2578);
		expect(payload!.Items[0].DirtyFields).toEqual(['Guests']);
		expect(payload!.Items[0].Guests).toBe(200);
		expect(payload!.Items[0].DateTimeFrom).toBeUndefined();
	});

	it('toApiDateTimeValue keeps local wall clock (no UTC Z)', () => {
		expect(toApiDateTimeValue('2026-12-10T02:00')).toBe('2026-12-10T02:00:00');
		expect(toApiDateTimeValue(new Date(2026, 11, 10, 2, 0, 0))).toBe('2026-12-10T02:00:00');
		expect(String(toApiDateTimeValue(new Date(2026, 11, 10, 2, 0, 0))).includes('Z')).toBe(false);
	});

	it('buildHallBookBatchPayload add-hall only inserts new hall (no empty DirtyFields rewrite)', () => {
		const payload = buildHallBookBatchPayload({
			IDOpportunity: 10,
			BookingGroupCode: 'G',
			isEdit: true,
			loadedBookingIds: [100],
			slotDirtyFlags: [true],
			slotDirtyKeys: [['IDHalls']],
			slots: [
				{
					dateTimeFrom: '2026-12-10T02:00',
					dateTimeTo: '2026-12-10T06:00',
					status: 'Confirmed',
					hallIds: [1, 2],
					hallBookingIds: { '1': 100 },
				},
			],
		});
		expect(payload).toBeTruthy();
		expect(payload!.CancelIds).toEqual([]);
		expect(payload!.ExcludeIds).toEqual([100]);
		expect(payload!.Items.length).toBe(1);
		expect(payload!.Items[0].Id).toBeUndefined();
		expect(payload!.Items[0].IDHalls).toEqual([2]);
		expect(payload!.Items[0].DateTimeFrom).toBe('2026-12-10T02:00:00');
		expect(String(payload!.Items[0].DateTimeFrom).includes('Z')).toBe(false);
	});

	it('buildHallBookBatchPayload returns null when edit has no dirty slots', () => {
		expect(
			buildHallBookBatchPayload({
				IDOpportunity: 1,
				BookingGroupCode: 'G',
				isEdit: true,
				loadedBookingIds: [1],
				slotDirtyFlags: [false],
				slotDirtyKeys: [[]],
				slots: [
					{
						dateTimeFrom: '2026-11-04T17:00',
						dateTimeTo: '2026-11-04T21:00',
						status: 'Confirmed',
						hallIds: [7],
						hallBookingIds: { '7': 1 },
					},
				],
			})
		).toBeNull();
	});

	it('multiHallDayBookFormErrors distinguishes missing vs inverted range', () => {
		expect(
			multiHallDayBookFormErrors({
				IDOpportunity: 1,
				slots: [{ dateTimeFrom: '2026-11-08T11:00', dateTimeTo: '2026-11-07T15:00', status: 'Confirmed', hallIds: [1] }],
			})
		).toContain(jasmine.objectContaining({ code: 'Schedule {n}: end must be after start', n: 1 }));
	});

	it('attachEditIdToBookBodies keeps Id on original hall and inserts the rest', () => {
		const bodies = [
			{ IDHalls: [10, 20], BookingGroupCode: 'G1', Status: 'Hold' },
			{ IDHalls: [30], BookingGroupCode: 'G1', Status: 'Hold' },
		];
		const out = attachEditIdToBookBodies(bodies, 500, 10);
		expect(out.length).toBe(3);
		expect(out[0]).toEqual(jasmine.objectContaining({ Id: 500, IDHall: 10, IDHalls: [10] }));
		expect(out[1]).toEqual(jasmine.objectContaining({ Id: undefined, IDHalls: [20] }));
		expect(out[2]).toEqual(jasmine.objectContaining({ IDHalls: [30] }));
		expect(out[2].Id).toBeUndefined();
	});

	it('attachEditIdToBookBodies is no-op without edit id/hall', () => {
		const bodies = [{ IDHalls: [10], Status: 'Hold' }];
		expect(attachEditIdToBookBodies(bodies, 0, 10)).toEqual(bodies);
		expect(attachEditIdToBookBodies(bodies, 500, null)).toEqual(bodies);
	});

	it('bookableHallSelectOptions: plain hall + hall-with-lines', () => {
		const halls = [
			{ Id: 1, Name: 'Ruby', Floor: '1' },
			{ Id: 2, Name: 'Amber', Floor: '1' },
		];
		const lines = [
			{ Id: 21, IDParent: 1, Name: 'Line A', LineNo: 1 },
			{ Id: 22, IDParent: 1, Name: 'Line B', LineNo: 2 },
		];
		const opts = bookableHallSelectOptions(halls, lines);
		expect(opts.map((o) => o.Id)).toEqual([21, 22, 2]);
		expect(opts[0].Name).toBe('Ruby / Line A');
		expect(opts[2].Name).toBe('Amber');
		expect(opts.find((o) => o.Id === 2)?.nodeType).toBe('hall');
	});

	it('bookingStatusColor reads SYS_Status.Color (no hardcode map)', () => {
		expect(bookingStatusColor('Confirmed', hallStatusList)).toBe('success');
		expect(bookingStatusColor('Hold', hallStatusList)).toBe('warning');
		expect(bookingStatusColor('Canceled', hallStatusList)).toBe('medium');
		expect(bookingStatusColor('Cancelled', hallStatusList)).toBe('medium');
		expect(bookingStatusColor('Unknown', hallStatusList)).toBe('medium');
		expect(isHallBookingCanceled('Canceled')).toBe(true);
		expect(isHallBookingCanceled('Cancelled')).toBe(true);
		expect(isHallBookingCanceled('Hold')).toBe(false);
		expect(bookModalStatusValue('Cancelled')).toBe('Canceled');
		expect(bookModalStatusValue('Hold')).toBe('Hold');
		expect(bookModalStatusValue('')).toBe('Hold');
		expect(availabilityColor(true)).toBe('success');
		expect(availabilityColor(false)).toBe('danger');
	});

	it('hallBookingViewFromQuery maps week/day/month', () => {
		expect(hallBookingViewFromQuery('week')).toBe('resourceTimelineWeek');
		expect(hallBookingViewFromQuery('day')).toBe('resourceTimelineDay');
		expect(hallBookingViewFromQuery('month')).toBe('resourceTimelineMonth');
		expect(hallBookingViewFromQuery('x')).toBeNull();
	});

	it('parseHallBookingDeepLinkDate / Focus — date+ids before load; blink/scroll in loadedData', () => {
		expect(parseHallBookingDeepLinkDate('2026-11-26')).toEqual(new Date(2026, 10, 26));
		expect(parseHallBookingDeepLinkDate('')).toBeNull();
		expect(parseHallBookingDeepLinkDate(null)).toBeNull();
		const qp = (m: Record<string, string>) => ({ get: (k: string) => m[k] ?? null });
		expect(parseHallBookingDeepLinkFocus(qp({ booking: '2586', idOpportunity: '8112' }))).toEqual({
			bookingId: 2586,
			opportunityId: 8112,
		});
		expect(parseHallBookingDeepLinkFocus(qp({ date: '2026-11-26' }))).toEqual({ bookingId: null, opportunityId: null });
	});

	it('scrollDeltaToCenter / pickVisibleFocusElement center the focused booking', () => {
		expect(scrollDeltaToCenter({ left: 200, top: 100, width: 40, height: 20 }, { left: 0, top: 0, width: 200, height: 200 })).toEqual({
			x: 120,
			y: 10,
		});
		const visible = { getClientRects: () => [{}] } as any;
		const hidden = { getClientRects: () => [] } as any;
		expect(pickVisibleFocusElement([hidden, visible])).toBe(visible);
		expect(pickVisibleFocusElement([hidden])).toBeNull();
	});

	it('sortAvailabilityRows puts free halls first', () => {
		const rows = sortAvailabilityRows([
			{ Name: 'B', IsAvailable: false, Floor: '1' },
			{ Name: 'A', IsAvailable: true, Floor: '2' },
		]);
		expect(rows[0].Name).toBe('A');
	});

	it('presetWindow dinner is 17–22', () => {
		const w = presetWindow(new Date(2026, 11, 1), 'dinner');
		expect(w.from.getHours()).toBe(17);
		expect(w.to.getHours()).toBe(22);
	});

	it('timelineBlocks clamps into window', () => {
		const blocks = timelineBlocks(
			[{ Id: 1, Status: 'Hold', Name: 'A', DateTimeFrom: '2026-12-01T12:00:00', DateTimeTo: '2026-12-01T14:00:00' }],
			'2026-12-01T11:00',
			'2026-12-01T15:00'
		);
		expect(blocks.length).toBe(1);
		expect(blocks[0].leftPct).toBeCloseTo(25, 0);
		expect(blocks[0].widthPct).toBeCloseTo(50, 0);
	});

	it('countAvailable and filterAvailableOnly', () => {
		const rows = [{ IsAvailable: true }, { IsAvailable: false }];
		expect(countAvailable(rows)).toEqual({ free: 1, busy: 1, total: 2 });
		expect(filterAvailableOnly(rows, true).length).toBe(1);
	});

	it('countPendingApprovalBookings only Submitted and only when canApprove', () => {
		const rows = [{ Status: 'Hold' }, { Status: 'Submitted' }, { Status: 'Submitted' }, { Status: 'Confirmed' }];
		expect(countPendingApprovalBookings(rows, false)).toBe(0);
		expect(countPendingApprovalBookings(rows, true)).toBe(2);
		expect(countPendingApprovalBookings([], true)).toBe(0);
	});

	it('defaultHallBookingListStatusSegment filters Submitted when pending count > 0', () => {
		expect(defaultHallBookingListStatusSegment(2)).toBe('Submitted');
		expect(defaultHallBookingListStatusSegment(1)).toBe('Submitted');
		expect(defaultHallBookingListStatusSegment(0)).toBe('All');
		expect(defaultHallBookingListStatusSegment(-1)).toBe('All');
	});

	it('hallBookingDetailActionFlags follows toolbarCommandRules matrix + permissions', () => {
		const allow = (btn: 'Submit' | 'Approve' | 'Disapprove' | 'Cancel' | 'Delete', st: string) =>
			hallBookingStatusesForCommand(btn).includes(st);
		const hold = hallBookingDetailActionFlags({
			status: 'Hold',
			bookingId: 1,
			canSubmit: true,
			canApprove: true,
			canCancel: true,
			canDelete: true,
		});
		expect(hold).toEqual({
			showSubmit: allow('Submit', 'Hold'),
			showApprove: allow('Approve', 'Hold'),
			showDisapprove: allow('Disapprove', 'Hold'),
			showCancel: allow('Cancel', 'Hold'),
			showDelete: allow('Delete', 'Hold'),
		});
		const submitted = hallBookingDetailActionFlags({
			status: 'Submitted',
			bookingId: 2,
			canSubmit: true,
			canApprove: true,
			canCancel: true,
			canDelete: true,
		});
		expect(submitted.showApprove).toBe(allow('Approve', 'Submitted'));
		expect(submitted.showDisapprove).toBe(allow('Disapprove', 'Submitted'));
		expect(submitted.showDelete).toBe(allow('Delete', 'Submitted'));
		expect(submitted.showCancel).toBe(allow('Cancel', 'Submitted'));
		expect(
			hallBookingDetailActionFlags({
				status: 'Hold',
				bookingId: 0,
				canSubmit: true,
				canApprove: true,
				canDelete: true,
			}).showDelete
		).toBe(false);
		expect(
			hallBookingDetailActionFlags({
				status: 'Submitted',
				bookingId: 5,
				canSubmit: false,
				canApprove: false,
				canCancel: false,
				canDelete: false,
			})
		).toEqual({
			showSubmit: false,
			showApprove: false,
			showDisapprove: false,
			showCancel: false,
			showDelete: false,
		});
	});

	it('hallBookingCreateSeedFromOpportunity for deal deep-link create', () => {
		expect(hallBookingCreateSeedFromOpportunity({ opportunityId: null })).toBeNull();
		expect(hallBookingCreateSeedFromOpportunity({ opportunityId: 0 })).toBeNull();
		expect(hallBookingCreateSeedFromOpportunity({ opportunityId: 7913, opportunityName: 'Deal A', opportunityCode: 'D-1' })).toEqual({
			IDOpportunity: 7913,
			OpportunityName: 'Deal A',
			OpportunityCode: 'D-1',
		});
		expect(hallBookingCreateSeedFromOpportunity({ opportunityId: 10 })).toEqual({ IDOpportunity: 10 });
	});

	it('shouldAppendNewHallBookingSlot only for deeplink create with hall/time', () => {
		expect(shouldAppendNewHallBookingSlot({ opportunityId: 10, hasHall: true, hasTimeRange: true })).toBe(true);
		expect(shouldAppendNewHallBookingSlot({ opportunityId: 10, hasHall: true })).toBe(true);
		expect(shouldAppendNewHallBookingSlot({ opportunityId: 10, hasTimeRange: true })).toBe(true);
		expect(shouldAppendNewHallBookingSlot({ opportunityId: 10 })).toBe(false);
		expect(shouldAppendNewHallBookingSlot({ bookingId: 5, opportunityId: 10, hasHall: true })).toBe(false);
		expect(shouldAppendNewHallBookingSlot({ opportunityId: null, hasHall: true })).toBe(false);
	});

	it('hallBookModalExpandedIndexes collapses old rows when appending', () => {
		expect(hallBookModalExpandedIndexes({ slotCount: 3, appendNewSlot: true })).toEqual([2]);
		expect(hallBookModalExpandedIndexes({ slotCount: 1, appendNewSlot: true })).toEqual([0]);
		expect(hallBookModalExpandedIndexes({ slotCount: 2, isEdit: true })).toEqual([]);
		expect(hallBookModalExpandedIndexes({ slotCount: 1, isEdit: false })).toEqual([0]);
		expect(hallBookModalExpandedIndexes({ slotCount: 0 })).toEqual([]);
	});

	it('hallBookingIdsFromSlotMap / canRemoveHallBookSchedule', () => {
		expect(hallBookingIdsFromSlotMap({ '10': 1, '20': 2, bad: 0 as any })).toEqual([1, 2]);
		expect(hallBookingIdsFromSlotMap(null)).toEqual([]);
		expect(canRemoveHallBookSchedule({ slotCount: 1, savedBookingIds: [5], status: 'Hold' })).toBe(true);
		expect(canRemoveHallBookSchedule({ slotCount: 1, savedBookingIds: [5], status: 'Submitted' })).toBe(false);
		expect(canRemoveHallBookSchedule({ slotCount: 1, savedBookingIds: [] })).toBe(false);
		expect(canRemoveHallBookSchedule({ slotCount: 2, savedBookingIds: [] })).toBe(true);
		expect(canRemoveHallBookSchedule({ readOnly: true, slotCount: 3, savedBookingIds: [1], status: 'Hold' })).toBe(false);
	});

	it('isHallBookingScheduleEditable only Hold / Unapproved', () => {
		expect(isHallBookingScheduleEditable('Hold')).toBe(true);
		expect(isHallBookingScheduleEditable('Unapproved')).toBe(true);
		expect(isHallBookingScheduleEditable('Submitted')).toBe(false);
		expect(isHallBookingScheduleEditable('Confirmed')).toBe(false);
		expect(isHallBookingScheduleEditable('Canceled')).toBe(false);
	});

	it('hallBookingGroupActionFlags ORs mixed statuses in one popup', () => {
		const flags = hallBookingGroupActionFlags({
			slots: [
				{ status: 'Hold', bookingIds: [1] },
				{ status: 'Submitted', bookingIds: [2] },
				{ status: 'Confirmed', bookingIds: [3] },
			],
			canSubmit: true,
			canApprove: true,
			canCancel: true,
			canDelete: true,
		});
		expect(flags.showSubmit).toBe(hallBookingStatusesForCommand('Submit').includes('Hold'));
		expect(flags.showApprove).toBe(hallBookingStatusesForCommand('Approve').includes('Submitted'));
		expect(flags.showDisapprove).toBe(
			hallBookingStatusesForCommand('Disapprove').includes('Submitted') ||
				hallBookingStatusesForCommand('Disapprove').includes('Confirmed')
		);
		expect(flags.showCancel).toBe(
			['Hold', 'Submitted', 'Confirmed'].some((st) => hallBookingStatusesForCommand('Cancel').includes(st))
		);
		expect(flags.showDelete).toBe(hallBookingStatusesForCommand('Delete').includes('Hold'));
		expect(hallBookingIdsForGroupAction([{ status: 'Hold', bookingIds: [1] }, { status: 'Submitted', bookingIds: [2, 2] }], 'submit')).toEqual(
			hallBookingStatusesForCommand('Submit').includes('Hold') ? [1] : []
		);
		expect(hallBookingIdsForGroupAction([{ status: 'Hold', bookingIds: [1] }, { status: 'Submitted', bookingIds: [2] }], 'approve')).toEqual(
			hallBookingStatusesForCommand('Approve').includes('Submitted') ? [2] : []
		);
		expect(hallBookingIdsForGroupAction([{ status: 'Hold', bookingIds: [1] }, { status: 'Confirmed', bookingIds: [3] }], 'delete')).toEqual(
			hallBookingStatusesForCommand('Delete').includes('Hold') ? [1] : []
		);
	});

	it('hallBookingActionConfirmLabel uses hall names for matching action rows', () => {
		const slots = [
			{ status: 'Hold', bookingIds: [1], hallNames: ['Sảnh A'] },
			{ status: 'Submitted', bookingIds: [2], hallNames: ['Sảnh B', 'Sảnh C'] },
			{ status: 'Confirmed', bookingIds: [3], hallNames: ['Sảnh D'] },
		];
		expect(hallBookingActionConfirmLabel(slots, 'submit')).toBe('Sảnh A');
		expect(hallBookingActionConfirmLabel(slots, 'approve')).toBe('Sảnh B, Sảnh C');
		expect(hallBookingActionConfirmLabel(slots, 'disapprove')).toBe('Sảnh B, Sảnh C, Sảnh D');
		expect(hallBookingActionConfirmLabel([{ status: 'Hold', bookingIds: [1], hallNames: [] }], 'submit', 'Fallback')).toBe('Fallback');
		expect(hallBookingActionConfirmLabel([], 'approve', 'Book schedule')).toBe('Book schedule');
	});

	it('filterBookingsByStatusSegment / hallBookingStatusSegmentCounts', () => {
		const rows = [{ Status: 'Hold' }, { Status: 'Submitted' }, { Status: 'Cancelled' }];
		expect(filterBookingsByStatusSegment(rows, 'All').length).toBe(3);
		expect(filterBookingsByStatusSegment(rows, 'Submitted').map((b) => b.Status)).toEqual(['Submitted']);
		expect(filterBookingsByStatusSegment(rows, 'Canceled').map((b) => b.Status)).toEqual(['Cancelled']);
		expect(hallBookingStatusSegmentCounts(rows, ['Hold', 'Submitted', 'Canceled'])).toEqual({
			All: 3,
			Hold: 1,
			Submitted: 1,
			Canceled: 1,
		});
	});

	it('hallBookingListTimeChip same-day bolds time vs cross-day full label', () => {
		expect(hallBookingListTimeChip('2026-11-07T15:00:00', '2026-11-07T21:00:00')).toEqual({
			label: '2026-11-07 15:00-21:00',
			sameDay: true,
			date: '2026-11-07',
			time: '15:00-21:00',
		});
		expect(hallBookingListTimeChip('2026-11-07T22:00:00', '2026-11-08T02:00:00')).toEqual({
			label: '2026-11-07 22:00 - 2026-11-08 02:00',
			sameDay: false,
		});
		expect(hallBookingListTimeChipLabel(null, null)).toBe('');
		expect(hallBookingListTimeChip(null, null)).toBeNull();
	});
});

