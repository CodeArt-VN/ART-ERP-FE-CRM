import {
	HALL_GRID_DRAG_THRESHOLD_PX,
	armGridClickSuppress,
	buildCalendarGridMatrix,
	buildGridSelectRect,
	buildLedgerGridMatrix,
	consumeGridClickSuppressState,
	dayWindowFromTo,
	gridPointerFromElement,
	gridSelectHighlightKeys,
	gridSelectKey,
	hourWindowFromTo,
	isDragArmed,
	normalizeIndexRange,
	openBookArgsFromGridSelect,
	refineGridSelectWindow,
	resolveGridDragCommit,
	shouldCapturePointerOnArm,
} from './hall-booking-grid-select.util';

describe('hall-booking-grid-select.util', () => {
	it('normalizeIndexRange / isDragArmed / day+hour windows', () => {
		expect(normalizeIndexRange(3, 1)).toEqual({ lo: 1, hi: 3 });
		expect(isDragArmed(3, 4, 5)).toBe(true);
		expect(isDragArmed(2, 2, 5)).toBe(false);
		expect(HALL_GRID_DRAG_THRESHOLD_PX).toBe(5);
		const d1 = new Date(2026, 11, 15);
		const d2 = new Date(2026, 11, 17);
		const day = dayWindowFromTo(d1, d2);
		expect(day.from.getHours()).toBe(11);
		expect(day.to.getDate()).toBe(17);
		expect(day.to.getHours()).toBe(15);
		const h0 = new Date(2026, 11, 15, 10, 0, 0);
		const h1 = new Date(2026, 11, 15, 13, 0, 0);
		const hour = hourWindowFromTo(h0, h1);
		expect(hour.from.getHours()).toBe(10);
		expect(hour.to.getHours()).toBe(13);
	});

	it('buildCalendarGridMatrix marks occupied / non-bookable', () => {
		const rows = [
			{ Id: 'g', isGroup: true, isBookable: false, IDHall: 0, sA: [] },
			{ Id: 'h1', isGroup: false, isBookable: true, IDHall: 10, sA: [{ Id: 1 }], sB: [] },
		];
		const columns = [
			{ Id: 'A', property: 'sA', start: new Date(2026, 11, 15), end: new Date(2026, 11, 16), unit: 'day' as const },
			{ Id: 'B', property: 'sB', start: new Date(2026, 11, 16), end: new Date(2026, 11, 17), unit: 'day' as const },
		];
		const m = buildCalendarGridMatrix({ rows, columns });
		expect(m[0][0].bookable).toBe(false);
		expect(m[1][0].occupied).toBe(true);
		expect(m[1][1].occupied).toBe(false);
		expect(m[1][1].hallId).toBe(10);
		expect(m[1][1].from.getHours()).toBe(11);
	});

	it('buildLedgerGridMatrix maps day×hall and skips subtotal', () => {
		const day = new Date(2026, 11, 15);
		const rows = [
			{ Id: '2026-12-15', DateObj: day, isSubtotal: false, h10: [], h11: [{ Id: 2 }] },
			{ Id: 'sub', isSubtotal: true, h10: 3, h11: 1 },
		];
		const columns = [
			{ Id: 10, property: 'h10', Name: 'A' },
			{ Id: 11, property: 'h11', Name: 'B' },
		];
		const m = buildLedgerGridMatrix({ rows, columns });
		expect(m[0][0].bookable).toBe(true);
		expect(m[0][1].occupied).toBe(true);
		expect(m[1][0].bookable).toBe(false);
	});

	it('buildGridSelectRect filters occupied; refine day window 11→15 across days', () => {
		const rows = [
			{ Id: 'h1', isGroup: false, isBookable: true, IDHall: 10, sA: [], sB: [{ Id: 9 }], sC: [] },
			{ Id: 'h2', isGroup: false, isBookable: true, IDHall: 20, sA: [], sB: [], sC: [] },
		];
		const columns = [
			{ Id: 'A', property: 'sA', start: new Date(2026, 11, 15), end: new Date(2026, 11, 16), unit: 'day' as const },
			{ Id: 'B', property: 'sB', start: new Date(2026, 11, 16), end: new Date(2026, 11, 17), unit: 'day' as const },
			{ Id: 'C', property: 'sC', start: new Date(2026, 11, 17), end: new Date(2026, 11, 18), unit: 'day' as const },
		];
		const matrix = buildCalendarGridMatrix({ rows, columns });
		const rect = refineGridSelectWindow(
			buildGridSelectRect({
				mode: 'calendar',
				matrix,
				anchor: { rowIndex: 0, colIndex: 0 },
				focus: { rowIndex: 1, colIndex: 2 },
			}),
			'day'
		);
		expect(rect.cells.length).toBe(6);
		expect(rect.payloadCells.every((c) => !c.occupied)).toBe(true);
		expect(rect.hallIds).toEqual([10, 20]);
		expect(rect.from?.getHours()).toBe(11);
		expect(rect.from?.getDate()).toBe(15);
		expect(rect.to?.getHours()).toBe(15);
		expect(rect.to?.getDate()).toBe(17);
		// occupied B on h1 excluded from payload
		expect(rect.payloadCells.some((c) => c.colKey === 'B' && c.hallId === 10)).toBe(false);
		const hl = gridSelectHighlightKeys(rect);
		expect(hl.blocked.has(gridSelectKey(0, 1))).toBe(true);
		expect(hl.select.has(gridSelectKey(0, 0))).toBe(true);
	});

	it('hour refine keeps slot ends; resolveGridDragCommit / openBookArgs', () => {
		const rows = [{ Id: 'h1', isGroup: false, isBookable: true, IDHall: 5, s0: [], s1: [], s2: [] }];
		const columns = [0, 1, 2].map((h) => ({
			Id: `T${h}`,
			property: `s${h}`,
			start: new Date(2026, 11, 15, h, 0, 0),
			end: new Date(2026, 11, 15, h + 1, 0, 0),
			unit: 'hour' as const,
		}));
		const matrix = buildCalendarGridMatrix({ rows, columns });
		const rect = refineGridSelectWindow(
			buildGridSelectRect({
				mode: 'calendar',
				matrix,
				anchor: { rowIndex: 0, colIndex: 0 },
				focus: { rowIndex: 0, colIndex: 2 },
			}),
			'hour'
		);
		expect(rect.from?.getHours()).toBe(0);
		expect(rect.to?.getHours()).toBe(3);
		expect(resolveGridDragCommit({ armed: false, rect: null })).toBeNull();
		expect(resolveGridDragCommit({ armed: false, rect })).toEqual(jasmine.objectContaining({ open: true }));
		const single = buildGridSelectRect({
			mode: 'calendar',
			matrix,
			anchor: { rowIndex: 0, colIndex: 1 },
			focus: { rowIndex: 0, colIndex: 1 },
		});
		expect(resolveGridDragCommit({ armed: false, rect: single })).toBeNull();
		const args = openBookArgsFromGridSelect(rect);
		expect(args?.hallIds).toEqual([5]);
		expect(args?.hallId).toBe(5);
	});

	it('pointer-capture only when newly armed; click-suppress arms + auto-clears + consume', () => {
		expect(shouldCapturePointerOnArm(false, false)).toBe(false);
		expect(shouldCapturePointerOnArm(false, true)).toBe(true);
		expect(shouldCapturePointerOnArm(true, true)).toBe(false);

		const state = { active: false };
		const scheduled: Array<() => void> = [];
		armGridClickSuppress(state, (cb) => scheduled.push(cb));
		expect(state.active).toBe(true);
		expect(scheduled.length).toBe(1);
		expect(consumeGridClickSuppressState(state)).toBe(true);
		expect(state.active).toBe(false);
		expect(consumeGridClickSuppressState(state)).toBe(false);

		armGridClickSuppress(state, (cb) => scheduled.push(cb));
		expect(state.active).toBe(true);
		scheduled[1]();
		expect(state.active).toBe(false);
	});

	it('all-occupied rect → open false; gridPointerFromElement', () => {
		const rows = [{ Id: 'h1', isGroup: false, isBookable: true, IDHall: 1, sA: [{ Id: 1 }] }];
		const columns = [
			{ Id: 'A', property: 'sA', start: new Date(2026, 11, 15), end: new Date(2026, 11, 16), unit: 'day' as const },
		];
		const matrix = buildCalendarGridMatrix({ rows, columns });
		const rect = buildGridSelectRect({
			mode: 'calendar',
			matrix,
			anchor: { rowIndex: 0, colIndex: 0 },
			focus: { rowIndex: 0, colIndex: 0 },
		});
		expect(resolveGridDragCommit({ armed: true, rect })).toEqual(jasmine.objectContaining({ open: false }));

		const host = document.createElement('div');
		host.setAttribute('data-hall-grid-row', '2');
		host.setAttribute('data-hall-grid-col', '4');
		const child = document.createElement('span');
		host.appendChild(child);
		expect(gridPointerFromElement(child)).toEqual({ rowIndex: 2, colIndex: 4 });
		expect(gridPointerFromElement(document.createElement('div'))).toBeNull();
	});
});
