import {
	buildCalV2Columns,
	buildCalV2Rows,
	calV2CollapsedIdsForExpandAll,
	calV2SlotColClass,
	calV2SlotUnit,
	flattenHallResourceRows,
	toggleCalV2CollapsedId,
} from './hall-booking-calendar-v2.util';
import { toDateKey } from './hall-booking-ledger.util';

describe('hall-booking-calendar-v2.util', () => {
	it('calV2SlotUnit: day→hour, week/month→day (parity with FC)', () => {
		expect(calV2SlotUnit('day')).toBe('hour');
		expect(calV2SlotUnit('week')).toBe('day');
		expect(calV2SlotUnit('month')).toBe('day');
	});

	it('buildCalV2Columns day = 24 hour slots', () => {
		const cols = buildCalV2Columns(new Date(2026, 10, 25), 'day', 1);
		expect(cols.length).toBe(24);
		expect(cols[0].Id).toBe('2026-11-25T00');
		expect(cols[0].label).toBe('00:00');
		expect(cols[11].Id).toBe('2026-11-25T11');
		expect(cols[11].unit).toBe('hour');
		expect(cols.every((c) => c.property.startsWith('s'))).toBe(true);
	});

	it('buildCalV2Columns week = Mon–Sun day columns', () => {
		const cols = buildCalV2Columns(new Date(2026, 10, 25), 'week', 1);
		expect(cols.map((c) => c.Id)).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']);
		expect(cols[0].unit).toBe('day');
		expect(cols[5].isWeekend).toBe(true);
		expect(cols[6].isWeekend).toBe(true);
		// Weekday keys drive lunar-date + hall-ledger-weekday gap (ledger parity).
		expect(cols[0].WeekdayKey).toBe('Mon');
		expect(cols[5].WeekdayKey).toBe('Sat');
		expect(cols[6].WeekdayKey).toBe('Sun');
	});

	it('buildCalV2Columns marks today for ledger hall-ledger-today class binding', () => {
		const today = new Date();
		const cols = buildCalV2Columns(today, 'week', 1);
		const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
		const hit = cols.find((c) => c.Id === todayKey);
		expect(hit?.isToday).toBe(true);
		expect(cols.filter((c) => c.isToday).length).toBe(1);
	});

	it('calV2SlotColClass puts weekend/today on the string that datatable cells bind', () => {
		expect(calV2SlotColClass({ isWeekend: false, isToday: false })).toBe('col-name hall-ledger-hall-col');
		expect(calV2SlotColClass({ isWeekend: true, isToday: false })).toContain('hall-ledger-weekend');
		expect(calV2SlotColClass({ isWeekend: false, isToday: true })).toContain('hall-ledger-today');
		expect(calV2SlotColClass({ isWeekend: true, isToday: true })).toContain('hall-ledger-weekend');
		expect(calV2SlotColClass({ isWeekend: true, isToday: true })).toContain('hall-ledger-today');
		// Shared ledger width class — no parallel hall-cal-v2-slot-* paint class.
		expect(calV2SlotColClass({ isWeekend: true, isToday: false })).toContain('hall-ledger-hall-col');
		expect(calV2SlotColClass({ isWeekend: true, isToday: false })).not.toContain('hall-cal-v2-slot');
	});

	it('flattenHallResourceRows respects collapsed parents', () => {
		const tree = [
			{
				id: 'b1',
				Name: 'Branch',
				nodeType: 'branch',
				leafIds: ['10', '11'],
				Subtotal: '2',
				children: [
					{
						id: '10',
						Name: 'Hall A',
						nodeType: 'hall',
						IDHall: 10,
						leafIds: ['10'],
						Subtotal: '1',
					},
					{
						id: 'hall:11',
						Name: 'Hall B',
						nodeType: 'hall-group',
						IDHall: 11,
						leafIds: ['11', '12'],
						Subtotal: '1',
						children: [{ id: '12', Name: 'Line 1', nodeType: 'line', IDHall: 12, leafIds: ['12'], Subtotal: '' }],
					},
				],
			},
		];
		const all = flattenHallResourceRows(tree);
		expect(all.map((r) => r.Id)).toEqual(['b1', '10', 'hall:11', '12']);
		expect(all[0].isGroup).toBe(true);
		expect(all[1].isBookable).toBe(true);
		expect(all[2].depth).toBe(1);
		expect(all[3].depth).toBe(2);

		const collapsed = flattenHallResourceRows(tree, ['hall:11']);
		expect(collapsed.map((r) => r.Id)).toEqual(['b1', '10', 'hall:11']);
	});

	it('toggleCalV2CollapsedId / calV2CollapsedIdsForExpandAll', () => {
		expect(toggleCalV2CollapsedId([], 'b1')).toEqual(['b1']);
		expect(toggleCalV2CollapsedId(['b1'], 'b1')).toEqual([]);
		const tree = [{ id: 'b1', children: [{ id: 'h1', children: [{ id: 'l1' }] }] }];
		expect(calV2CollapsedIdsForExpandAll(tree, true)).toEqual([]);
		expect(calV2CollapsedIdsForExpandAll(tree, false)).toEqual(['b1', 'h1']);
	});

	it('buildCalV2Rows puts bookings on hall leaf + slot counts on branch', () => {
		const tree = [
			{
				id: 'b1',
				Name: 'Branch',
				nodeType: 'branch',
				leafIds: ['10'],
				Subtotal: '1',
				children: [{ id: '10', Name: 'Hall A', nodeType: 'hall', IDHall: 10, leafIds: ['10'], Subtotal: '1' }],
			},
		];
		const flat = flattenHallResourceRows(tree);
		const cols = buildCalV2Columns(new Date(2026, 10, 25), 'week', 1);
		const wed = cols.find((c) => c.Id === '2026-11-25')!;
		const bookings = [
			{
				Id: 99,
				IDHall: 10,
				Status: 'Hold',
				DateTimeFrom: '2026-11-25T11:00:00',
				DateTimeTo: '2026-11-25T15:00:00',
				OpportunityName: 'Opp',
			},
		];
		const rows = buildCalV2Rows(flat, cols, bookings, () => 'warning');
		const hall = rows.find((r) => r.Id === '10')!;
		const branch = rows.find((r) => r.Id === 'b1')!;
		const cells = hall[wed.property] as any[];
		expect(cells.length).toBe(1);
		expect(cells[0].Id).toBe(99);
		expect(cells[0].Color).toBe('warning');
		expect(branch[wed.property]).toBe(1);
		expect(branch[cols[0].property]).toBe('');
	});

	it('buildCalV2Rows day hours: booking spans overlapping hour cells (stable Id)', () => {
		const flat = flattenHallResourceRows([{ id: '10', Name: 'Hall', nodeType: 'hall', IDHall: 10, leafIds: ['10'], Subtotal: '1' }]);
		const cols = buildCalV2Columns(new Date(2026, 10, 25), 'day', 1);
		const bookings = [
			{
				Id: 7,
				IDHall: 10,
				Status: 'Confirmed',
				DateTimeFrom: '2026-11-25T11:00:00',
				DateTimeTo: '2026-11-25T13:00:00',
				OpportunityName: 'X',
			},
		];
		const rows = buildCalV2Rows(flat, cols, bookings, () => 'success');
		const hall = rows[0];
		const h10 = cols.find((c) => c.Id === '2026-11-25T10')!;
		const h11 = cols.find((c) => c.Id === '2026-11-25T11')!;
		const h12 = cols.find((c) => c.Id === '2026-11-25T12')!;
		const h13 = cols.find((c) => c.Id === '2026-11-25T13')!;
		expect((hall[h10.property] as any[]).length).toBe(0);
		expect((hall[h11.property] as any[])[0].Id).toBe(7);
		expect((hall[h12.property] as any[])[0].Id).toBe(7);
		expect((hall[h13.property] as any[]).length).toBe(0);
		expect(toDateKey(cols[0].start)).toBe('2026-11-25');
	});

	it('hall-group row shows hall-id bookings; line row shows line bookings', () => {
		const tree = [
			{
				id: 'hall:5',
				Name: 'Big',
				nodeType: 'hall-group',
				IDHall: 5,
				leafIds: ['5', '6'],
				Subtotal: '2',
				children: [{ id: '6', Name: 'L1', nodeType: 'line', IDHall: 6, leafIds: ['6'], Subtotal: '1' }],
			},
		];
		const flat = flattenHallResourceRows(tree);
		const cols = buildCalV2Columns(new Date(2026, 10, 25), 'week', 1);
		const wed = cols.find((c) => c.Id === '2026-11-25')!;
		const bookings = [
			{ Id: 1, IDHall: 5, Status: 'Hold', DateTimeFrom: '2026-11-25T11:00:00', DateTimeTo: '2026-11-25T12:00:00', OpportunityName: 'H' },
			{ Id: 2, IDHall: 6, Status: 'Hold', DateTimeFrom: '2026-11-25T14:00:00', DateTimeTo: '2026-11-25T15:00:00', OpportunityName: 'L' },
		];
		const rows = buildCalV2Rows(flat, cols, bookings, () => 'warning');
		const group = rows.find((r) => r.Id === 'hall:5')!;
		const line = rows.find((r) => r.Id === '6')!;
		expect((group[wed.property] as any[]).map((c) => c.Id)).toEqual([1]);
		expect((line[wed.property] as any[]).map((c) => c.Id)).toEqual([2]);
	});
});
