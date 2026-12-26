import {
	buildLedgerHallColumns,
	buildLedgerRows,
	clampHallBookingCalNameColWidth,
	fcViewFromRangeUnit,
	fitHallBookingCalNameColWidth,
	formatLedgerTotal,
	HALL_BOOKING_CAL_NAME_COL_FIT_PAD,
	HALL_BOOKING_CAL_NAME_COL_WIDTH_DEFAULT,
	HALL_BOOKING_CAL_NAME_COL_WIDTH_KEY,
	HALL_BOOKING_CAL_NAME_COL_WIDTH_MAX,
	HALL_BOOKING_CAL_NAME_COL_WIDTH_MIN,
	HALL_BOOKING_RANGE_UNIT_KEY,
	HALL_BOOKING_VIEW_MODE_KEY,
	hallBookingModeFromQuery,
	hallBookingRangeUnitFromValue,
	ledgerDayList,
	ledgerRangeBounds,
	nextHallBookingCalNameColWidth,
	rangeUnitFromFcView,
	mergeHallBookingQueryParams,
	readStoredHallBookingCalNameColWidth,
	readStoredHallBookingRangeUnit,
	readStoredHallBookingViewMode,
	shiftLedgerAnchor,
	toDateKey,
	isWeekendDay,
	toDateLabel,
	toWeekdayKey,
	toggleLedgerHighlightKey,
	writeStoredHallBookingCalNameColWidth,
	writeStoredHallBookingRangeUnit,
	writeStoredHallBookingViewMode,
} from './hall-booking-ledger.util';

describe('hall-booking-ledger.util', () => {
	it('toDateKey formats local yyyy-MM-dd', () => {
		expect(toDateKey(new Date(2026, 10, 25, 15, 30))).toBe('2026-11-25');
		expect(toDateKey(null)).toBe('');
	});

	it('toDateLabel formats dd/MM', () => {
		expect(toDateLabel(new Date(2026, 10, 25))).toBe('25/11');
		expect(toDateLabel(new Date(2026, 0, 5))).toBe('05/01');
	});

	it('toWeekdayKey / isWeekendDay (Mon–Sun → translate keys)', () => {
		// 2026-11-25 = Wednesday
		expect(toWeekdayKey(new Date(2026, 10, 25))).toBe('Wed');
		expect(isWeekendDay(new Date(2026, 10, 25))).toBe(false);
		// 2026-11-28 = Saturday, 2026-11-29 = Sunday
		expect(toWeekdayKey(new Date(2026, 10, 28))).toBe('Sat');
		expect(toWeekdayKey(new Date(2026, 10, 29))).toBe('Sun');
		expect(isWeekendDay(new Date(2026, 10, 28))).toBe(true);
		expect(isWeekendDay(new Date(2026, 10, 29))).toBe(true);
		expect(toWeekdayKey(new Date(2026, 10, 23))).toBe('Mon');
	});

	it('toggleLedgerHighlightKey toggles one day highlight', () => {
		expect(toggleLedgerHighlightKey(null, '2026-11-25')).toBe('2026-11-25');
		expect(toggleLedgerHighlightKey('2026-11-25', '2026-11-25')).toBeNull();
		expect(toggleLedgerHighlightKey('2026-11-25', '2026-11-26')).toBe('2026-11-26');
		expect(toggleLedgerHighlightKey('2026-11-25', '')).toBe('2026-11-25');
	});

	it('hallBookingModeFromQuery maps calendar/ledger; legacy calendar-v2 → calendar', () => {
		expect(hallBookingModeFromQuery('ledger')).toBe('ledger');
		expect(hallBookingModeFromQuery('book')).toBe('ledger');
		expect(hallBookingModeFromQuery('calendar')).toBe('calendar');
		expect(hallBookingModeFromQuery('calendar-v2')).toBe('calendar');
		expect(hallBookingModeFromQuery('calendarv2')).toBe('calendar');
		expect(hallBookingModeFromQuery('cal-v2')).toBe('calendar');
		expect(hallBookingModeFromQuery('x')).toBeNull();
	});

	it('read/writeStoredHallBookingViewMode round-trip', () => {
		const mem: Record<string, string> = {};
		const storage = {
			getItem: (k: string) => mem[k] ?? null,
			setItem: (k: string, v: string) => {
				mem[k] = v;
			},
		};
		expect(readStoredHallBookingViewMode(storage)).toBeNull();
		writeStoredHallBookingViewMode('ledger', storage);
		expect(mem[HALL_BOOKING_VIEW_MODE_KEY]).toBe('ledger');
		expect(readStoredHallBookingViewMode(storage)).toBe('ledger');
		writeStoredHallBookingViewMode('calendar', storage);
		expect(readStoredHallBookingViewMode(storage)).toBe('calendar');
		storage.setItem('hall-booking.viewMode', 'calendar-v2');
		expect(readStoredHallBookingViewMode(storage)).toBe('calendar');
	});

	it('read/writeStoredHallBookingRangeUnit round-trip (day/week/month)', () => {
		const mem: Record<string, string> = {};
		const storage = {
			getItem: (k: string) => mem[k] ?? null,
			setItem: (k: string, v: string) => {
				mem[k] = v;
			},
		};
		expect(hallBookingRangeUnitFromValue('month')).toBe('month');
		expect(hallBookingRangeUnitFromValue('x')).toBeNull();
		expect(readStoredHallBookingRangeUnit(storage)).toBeNull();
		writeStoredHallBookingRangeUnit('day', storage);
		expect(mem[HALL_BOOKING_RANGE_UNIT_KEY]).toBe('day');
		expect(readStoredHallBookingRangeUnit(storage)).toBe('day');
		writeStoredHallBookingRangeUnit('week', storage);
		expect(readStoredHallBookingRangeUnit(storage)).toBe('week');
	});

	it('clampHallBookingCalNameColWidth respects min/max/default', () => {
		expect(clampHallBookingCalNameColWidth(220)).toBe(220);
		expect(clampHallBookingCalNameColWidth(HALL_BOOKING_CAL_NAME_COL_WIDTH_MIN - 40)).toBe(HALL_BOOKING_CAL_NAME_COL_WIDTH_MIN);
		expect(clampHallBookingCalNameColWidth(HALL_BOOKING_CAL_NAME_COL_WIDTH_MAX + 80)).toBe(HALL_BOOKING_CAL_NAME_COL_WIDTH_MAX);
		expect(clampHallBookingCalNameColWidth(Number.NaN)).toBe(HALL_BOOKING_CAL_NAME_COL_WIDTH_DEFAULT);
		expect(clampHallBookingCalNameColWidth(null)).toBe(HALL_BOOKING_CAL_NAME_COL_WIDTH_DEFAULT);
		expect(nextHallBookingCalNameColWidth(220, 50)).toBe(270);
		expect(nextHallBookingCalNameColWidth(220, -200)).toBe(HALL_BOOKING_CAL_NAME_COL_WIDTH_MIN);
		expect(nextHallBookingCalNameColWidth(220, 500)).toBe(HALL_BOOKING_CAL_NAME_COL_WIDTH_MAX);
	});

	it('fitHallBookingCalNameColWidth takes max content + pad then clamps', () => {
		expect(fitHallBookingCalNameColWidth([100, 180, 160])).toBe(180 + HALL_BOOKING_CAL_NAME_COL_FIT_PAD);
		expect(fitHallBookingCalNameColWidth([10], 0)).toBe(HALL_BOOKING_CAL_NAME_COL_WIDTH_MIN);
		expect(fitHallBookingCalNameColWidth([500], 0)).toBe(HALL_BOOKING_CAL_NAME_COL_WIDTH_MAX);
		expect(fitHallBookingCalNameColWidth([])).toBe(clampHallBookingCalNameColWidth(HALL_BOOKING_CAL_NAME_COL_FIT_PAD));
		expect(fitHallBookingCalNameColWidth(null)).toBe(clampHallBookingCalNameColWidth(HALL_BOOKING_CAL_NAME_COL_FIT_PAD));
	});

	it('read/writeStoredHallBookingCalNameColWidth round-trip + clamp', () => {
		const mem: Record<string, string> = {};
		const storage = {
			getItem: (k: string) => mem[k] ?? null,
			setItem: (k: string, v: string) => {
				mem[k] = v;
			},
		};
		expect(readStoredHallBookingCalNameColWidth(storage)).toBeNull();
		writeStoredHallBookingCalNameColWidth(300, storage);
		expect(mem[HALL_BOOKING_CAL_NAME_COL_WIDTH_KEY]).toBe('300');
		expect(readStoredHallBookingCalNameColWidth(storage)).toBe(300);
		writeStoredHallBookingCalNameColWidth(9999, storage);
		expect(readStoredHallBookingCalNameColWidth(storage)).toBe(HALL_BOOKING_CAL_NAME_COL_WIDTH_MAX);
		storage.setItem(HALL_BOOKING_CAL_NAME_COL_WIDTH_KEY, 'not-a-number');
		expect(readStoredHallBookingCalNameColWidth(storage)).toBeNull();
	});

	it('rangeUnitFromFcView / fcViewFromRangeUnit round-trip', () => {
		expect(rangeUnitFromFcView('resourceTimelineDay')).toBe('day');
		expect(rangeUnitFromFcView('resourceTimelineMonth')).toBe('month');
		expect(rangeUnitFromFcView('resourceTimelineWeek')).toBe('week');
		expect(fcViewFromRangeUnit('day')).toBe('resourceTimelineDay');
		expect(fcViewFromRangeUnit('month')).toBe('resourceTimelineMonth');
		expect(fcViewFromRangeUnit('week')).toBe('resourceTimelineWeek');
	});

	it('mergeHallBookingQueryParams updates view so F5 keeps month after user range change', () => {
		const merged = mergeHallBookingQueryParams(
			{ date: '2027-01-23', booking: '2562' },
			{ view: 'month' }
		);
		expect(merged).toEqual({ view: 'month', date: '2027-01-23', booking: '2562' });
		expect(mergeHallBookingQueryParams({ view: 'week' }, { view: null, mode: 'ledger' })).toEqual({ mode: 'ledger' });
	});

	it('ledgerRangeBounds week starts Monday when firstDay=1', () => {
		// Wed 25 Nov 2026
		const { from, to } = ledgerRangeBounds(new Date(2026, 10, 25), 'week', 1);
		expect(toDateKey(from)).toBe('2026-11-23');
		expect(toDateKey(to)).toBe('2026-11-29');
	});

	it('calendar↔ledger share the same Day/Week/Month window for one anchor', () => {
		const anchor = new Date(2026, 10, 25);
		const week = ledgerRangeBounds(anchor, 'week', 1);
		expect(ledgerDayList(week.from, week.to).map(toDateKey)).toEqual([
			'2026-11-23',
			'2026-11-24',
			'2026-11-25',
			'2026-11-26',
			'2026-11-27',
			'2026-11-28',
			'2026-11-29',
		]);
		const day = ledgerRangeBounds(anchor, 'day', 1);
		expect(ledgerDayList(day.from, day.to).map(toDateKey)).toEqual(['2026-11-25']);
	});

	it('ledgerRangeBounds day and month', () => {
		const day = ledgerRangeBounds(new Date(2026, 10, 25), 'day');
		expect(toDateKey(day.from)).toBe('2026-11-25');
		expect(toDateKey(day.to)).toBe('2026-11-25');
		const month = ledgerRangeBounds(new Date(2026, 10, 25), 'month');
		expect(toDateKey(month.from)).toBe('2026-11-01');
		expect(toDateKey(month.to)).toBe('2026-11-30');
	});

	it('ledgerDayList lists inclusive days', () => {
		const days = ledgerDayList(new Date(2026, 10, 23), new Date(2026, 10, 25));
		expect(days.map(toDateKey)).toEqual(['2026-11-23', '2026-11-24', '2026-11-25']);
	});

	it('shiftLedgerAnchor steps by unit', () => {
		const a = new Date(2026, 10, 25);
		expect(toDateKey(shiftLedgerAnchor(a, 'day', 1))).toBe('2026-11-26');
		expect(toDateKey(shiftLedgerAnchor(a, 'week', -1))).toBe('2026-11-18');
		expect(toDateKey(shiftLedgerAnchor(a, 'month', 1))).toBe('2026-12-25');
	});

	it('buildLedgerHallColumns uses calendar tree order (hall-group + lines)', () => {
		const cols = buildLedgerHallColumns(
			[
				{ Id: 1, IDBranch: 24, Name: 'Ruby', Floor: '1', Sort: 1 },
				{ Id: 2, IDBranch: 24, Name: 'Amber', Floor: '1', Sort: 2 },
			],
			[
				{ Id: 21, IDParent: 1, IDBranch: 24, Name: 'Line A', LineNo: 1 },
				{ Id: 22, IDParent: 1, IDBranch: 24, Name: 'Line B', LineNo: 2 },
			],
			[{ Id: 24, Name: 'Center' }]
		);
		expect(cols.map((c) => c.Id)).toEqual([1, 21, 22, 2]);
		expect(cols[0].property).toBe('h1');
		expect(cols[0].Name).toBe('Ruby');
		expect(cols[3].Name).toBe('Amber');
	});

	it('buildLedgerHallColumns with branches matches calendar Branch→Floor→Sort order', () => {
		const cols = buildLedgerHallColumns(
			[
				{ Id: 2, IDBranch: 24, Name: 'Ruby', Floor: '1', Sort: 2 },
				{ Id: 1, IDBranch: 24, Name: 'Amber', Floor: '1', Sort: 1 },
				{ Id: 3, IDBranch: 24, Name: 'Marble', Floor: '2', Sort: 1 },
			],
			[
				{ Id: 21, IDParent: 2, IDBranch: 24, Name: 'Line 1', LineNo: 1 },
				{ Id: 22, IDParent: 2, IDBranch: 24, Name: 'Line 2', LineNo: 2 },
			],
			[{ Id: 24, Name: 'The ADORA Center' }]
		);
		// Calendar DFS: Amber, Ruby (hall-group), Line1, Line2, Marble
		expect(cols.map((c) => c.Id)).toEqual([1, 2, 21, 22, 3]);
		expect(cols.map((c) => c.Name)).toEqual(['Amber', 'Ruby', 'Line 1', 'Line 2', 'Marble']);
	});

	it('buildLedgerHallColumns without branch meta keeps first-seen branch then Floor→Sort', () => {
		const cols = buildLedgerHallColumns(
			[
				{ Id: 3, IDBranch: 10, Name: 'Zulu', Floor: '1', Sort: 1 },
				{ Id: 1, IDBranch: 24, Name: 'Amber', Floor: '2', Sort: 1 },
				{ Id: 2, IDBranch: 24, Name: 'Ruby', Floor: '1', Sort: 1 },
			],
			[],
			[]
		);
		// branchesFromHalls: 10 then 24; within 24 floor 1 before floor 2
		expect(cols.map((c) => c.Id)).toEqual([3, 2, 1]);
	});

	it('buildLedgerHallColumns puts Floor G before numbered floors (ground = 0)', () => {
		const cols = buildLedgerHallColumns(
			[
				{ Id: 1, IDBranch: 24, Name: 'Crystal', Floor: 'G', Sort: 1 },
				{ Id: 3, IDBranch: 24, Name: 'Ruby', Floor: '1', Sort: 3 },
				{ Id: 2, IDBranch: 24, Name: 'Sapphire', Floor: 'G', Sort: 2 },
				{ Id: 8, IDBranch: 24, Name: 'Emerald', Floor: '2', Sort: 8 },
			],
			[],
			[{ Id: 24, Name: 'The ADORA Center' }]
		);
		expect(cols.map((c) => c.Name)).toEqual(['Crystal', 'Sapphire', 'Ruby', 'Emerald']);
	});

	it('buildLedgerHallColumns follows branch meta order (Adora before Le Dong)', () => {
		const cols = buildLedgerHallColumns(
			[
				{ Id: 10, IDBranch: 26, Name: 'Hall L', Floor: '1' },
				{ Id: 11, IDBranch: 25, Name: 'Hall A', Floor: '1' },
			],
			[],
			[
				{ Id: 25, Name: 'The ADORA Legend' },
				{ Id: 26, Name: 'Le DONG PHUONG Lũy Bán Bích' },
			]
		);
		expect(cols.map((c) => c.Id)).toEqual([11, 10]);
		expect(cols.map((c) => c.Name)).toEqual(['Hall A', 'Hall L']);
	});

	it('formatLedgerTotal hides zero like calendar Subtotal', () => {
		expect(formatLedgerTotal(0)).toBe('');
		expect(formatLedgerTotal(3)).toBe('3');
	});

	it('buildLedgerRows marks today', () => {
		const today = new Date();
		const cols = buildLedgerHallColumns([{ Id: 1, Name: 'A' }], []);
		const rows = buildLedgerRows([today], cols, []);
		const dayRow = rows.find((r) => !r.isSubtotal);
		expect(dayRow?.isToday).toBe(true);
		expect(dayRow?.Id).toBe(toDateKey(today));
	});

	it('buildLedgerRows maps bookings into hall cells by day', () => {
		const cols = buildLedgerHallColumns([{ Id: 2, Name: 'Amber' }], []);
		const days = [new Date(2026, 10, 25), new Date(2026, 10, 26)];
		const bookings = [
			{
				Id: 10,
				IDHall: 2,
				Status: 'Confirmed',
				OpportunityName: 'Wedding',
				DateTimeFrom: '2026-11-25T11:00:00',
				DateTimeTo: '2026-11-25T15:00:00',
			},
			{
				Id: 11,
				IDHall: 2,
				Status: 'Hold',
				OpportunityName: 'Party',
				DateTimeFrom: '2026-11-26T17:00:00',
				DateTimeTo: '2026-11-26T22:00:00',
			},
			{
				Id: 12,
				IDHall: 99,
				Status: 'Hold',
				OpportunityName: 'Other',
				DateTimeFrom: '2026-11-25T11:00:00',
				DateTimeTo: '2026-11-25T15:00:00',
			},
		];
		const statusColor = (s: string) =>
			s === 'Confirmed' ? 'success' : s === 'Hold' ? 'warning' : 'medium';
		const rows = buildLedgerRows(days, cols, bookings, statusColor, { bookingId: 10 });
		expect(rows.length).toBe(3); // subtotal + 2 days
		expect(rows[0].isSubtotal).toBe(true);
		expect(rows[0].h2).toBe(2);
		expect(rows[0].Subtotal).toBe(2);
		expect(rows[1].Id).toBe('2026-11-25');
		expect(rows[1].DateLabel).toBe('25/11');
		expect(rows[1].WeekdayKey).toBe('Wed');
		expect(rows[1].isWeekend).toBe(false);
		expect(rows[1].LunarLabel).toBe('17/10');
		expect(rows[1].h2.length).toBe(1);
		expect(rows[1].h2[0].Id).toBe(10);
		expect(rows[1].h2[0].Color).toBe('success');
		expect(rows[1].h2[0].label).toBe('11-15h Wedding');
		expect(rows[1].h2[0].title).toBe('11-15h Wedding');
		expect(rows[1].h2[0].isFocus).toBe(true);
		expect(rows[1].Subtotal).toBe(1);
		expect(rows[2].h2[0].Id).toBe(11);
		expect(rows[2].h2[0].Color).toBe('warning');
		expect(rows[2].h2[0].label).toBe('17-22h Party');
		expect(rows[2].h2[0].isFocus).toBe(false);
		expect(rows[2].Subtotal).toBe(1);
	});

	it('buildLedgerRows keeps stable cell.Id across rebuild (NG0956 track key)', () => {
		const cols = buildLedgerHallColumns([{ Id: 2, Name: 'Amber' }], []);
		const days = [new Date(2026, 10, 25)];
		const bookings = [
			{
				Id: 10,
				IDHall: 2,
				Status: 'Confirmed',
				OpportunityName: 'Wedding',
				DateTimeFrom: '2026-11-25T11:00:00',
				DateTimeTo: '2026-11-25T15:00:00',
			},
		];
		const a = buildLedgerRows(days, cols, bookings, () => 'success', { bookingId: 10 });
		const b = buildLedgerRows(days, cols, bookings, () => 'success', null);
		expect(a[1].h2[0]).not.toBe(b[1].h2[0]); // new object each build
		expect(a[1].h2[0].Id).toBe(10);
		expect(b[1].h2[0].Id).toBe(10); // template tracks cell.Id, not identity
		expect(a[1].h2[0].isFocus).toBe(true);
		expect(b[1].h2[0].isFocus).toBe(false);
	});
});
