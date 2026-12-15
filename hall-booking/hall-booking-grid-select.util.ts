/** Pure helpers for hall-booking grid drag-select (Lịch halls×slots + Bảng days×halls). No Angular. */

export type HallGridSelectMode = 'calendar' | 'ledger';

export type HallGridCellRef = {
	rowKey: string;
	colKey: string;
	rowIndex: number;
	colIndex: number;
	hallId: number;
	from: Date;
	to: Date;
	occupied: boolean;
	bookable: boolean;
};

export type HallGridSelectRect = {
	mode: HallGridSelectMode;
	/** Full rectangle including blocked cells (for highlight). */
	cells: HallGridCellRef[];
	/** Bookable + empty only — payload for openBook. */
	payloadCells: HallGridCellRef[];
	hallIds: number[];
	from: Date | null;
	to: Date | null;
};

export type HallGridPointer = { rowIndex: number; colIndex: number };

export const HALL_GRID_DRAG_THRESHOLD_PX = 5;

/** Inclusive integer range normalized so a≤b. */
export function normalizeIndexRange(a: number, b: number): { lo: number; hi: number } {
	const x = Number(a);
	const y = Number(b);
	if (!Number.isFinite(x) || !Number.isFinite(y)) return { lo: 0, hi: -1 };
	return x <= y ? { lo: x, hi: y } : { lo: y, hi: x };
}

/** Day-window defaults (plan A): 11:00 first day → 15:00 last day. */
export function dayWindowFromTo(firstDay: Date, lastDay: Date): { from: Date; to: Date } {
	const a = firstDay instanceof Date ? firstDay : new Date(firstDay);
	const b = lastDay instanceof Date ? lastDay : new Date(lastDay);
	const from = new Date(a.getFullYear(), a.getMonth(), a.getDate(), 11, 0, 0, 0);
	const to = new Date(b.getFullYear(), b.getMonth(), b.getDate(), 15, 0, 0, 0);
	return { from, to };
}

/** Hour span: start of first hour cell → end of last hour cell. */
export function hourWindowFromTo(firstStart: Date, lastEnd: Date): { from: Date; to: Date } {
	return { from: new Date(firstStart), to: new Date(lastEnd) };
}

export function isDragArmed(dx: number, dy: number, thresholdPx = HALL_GRID_DRAG_THRESHOLD_PX): boolean {
	return Math.hypot(Number(dx) || 0, Number(dy) || 0) >= thresholdPx;
}

/**
 * Pointer-capture must NOT run on pointerdown: browsers often drop the subsequent
 * `click` when capture was taken, so a no-move tap never reaches the cell handler.
 * Capture only when the gesture newly crosses the drag threshold.
 */
export function shouldCapturePointerOnArm(wasArmed: boolean, nowArmed: boolean): boolean {
	return !wasArmed && !!nowArmed;
}

/**
 * After a committed drag `pointerup`, suppress the synthetic cell `click` once.
 * Always schedule a macrotask clear so a missing click cannot leave the flag stuck.
 */
export type GridClickSuppressState = { active: boolean };

export function armGridClickSuppress(state: GridClickSuppressState, scheduleClear: (cb: () => void) => void = (cb) => setTimeout(cb, 0)): void {
	state.active = true;
	scheduleClear(() => {
		state.active = false;
	});
}

/** @returns true when the click should be ignored (and clears the one-shot flag). */
export function consumeGridClickSuppressState(state: GridClickSuppressState): boolean {
	if (!state.active) return false;
	state.active = false;
	return true;
}

/**
 * Build rectangle of cell refs from a dense grid matrix (row-major).
 * Missing matrix cells are skipped; occupied/non-bookable stay in `cells` but leave `payloadCells`.
 */
export function buildGridSelectRect(opts: {
	mode: HallGridSelectMode;
	matrix: (HallGridCellRef | null | undefined)[][];
	anchor: HallGridPointer;
	focus: HallGridPointer;
}): HallGridSelectRect {
	const mode = opts.mode;
	const { lo: r0, hi: r1 } = normalizeIndexRange(opts.anchor.rowIndex, opts.focus.rowIndex);
	const { lo: c0, hi: c1 } = normalizeIndexRange(opts.anchor.colIndex, opts.focus.colIndex);
	const cells: HallGridCellRef[] = [];
	for (let r = r0; r <= r1; r++) {
		const row = opts.matrix[r] || [];
		for (let c = c0; c <= c1; c++) {
			const cell = row[c];
			if (cell) cells.push(cell);
		}
	}
	const payloadCells = cells.filter((c) => c.bookable && !c.occupied && Number.isFinite(c.hallId) && c.hallId > 0);
	const hallIds = [...new Set(payloadCells.map((c) => c.hallId))].sort((a, b) => a - b);
	let from: Date | null = null;
	let to: Date | null = null;
	if (payloadCells.length) {
		from = new Date(Math.min(...payloadCells.map((c) => c.from.getTime())));
		to = new Date(Math.max(...payloadCells.map((c) => c.to.getTime())));
	}
	return { mode, cells, payloadCells, hallIds, from, to };
}

/**
 * Drag commit result: null = treat as click (no drag / single empty cell without arming).
 * Empty payload after filter → `{ open: false }` (no modal).
 */
export function resolveGridDragCommit(opts: {
	armed: boolean;
	rect: HallGridSelectRect | null | undefined;
}): { open: boolean; rect: HallGridSelectRect } | null {
	const rect = opts.rect;
	if (!rect) return null;
	const multi = rect.cells.length > 1;
	if (!opts.armed && !multi) return null;
	if (!rect.payloadCells.length || !rect.from || !rect.to || !rect.hallIds.length) {
		return { open: false, rect };
	}
	return { open: true, rect };
}

/** Map openBook args from a committed select rect (primary hall = first id). */
export function openBookArgsFromGridSelect(rect: HallGridSelectRect): {
	hallId: number;
	hallIds: number[];
	from: Date;
	to: Date;
} | null {
	if (!rect?.hallIds?.length || !rect.from || !rect.to) return null;
	return {
		hallId: rect.hallIds[0],
		hallIds: [...rect.hallIds],
		from: rect.from,
		to: rect.to,
	};
}

/** Parse data-hall-grid-row / data-hall-grid-col from a DOM element (or closest). */
export function gridPointerFromElement(el: Element | null | undefined): HallGridPointer | null {
	const node = el?.closest?.('[data-hall-grid-row][data-hall-grid-col]') as HTMLElement | null;
	if (!node) return null;
	const rowIndex = Number(node.getAttribute('data-hall-grid-row'));
	const colIndex = Number(node.getAttribute('data-hall-grid-col'));
	if (!Number.isFinite(rowIndex) || !Number.isFinite(colIndex)) return null;
	return { rowIndex, colIndex };
}

/** Keys currently selected for highlight class binding. */
export function gridSelectKey(rowIndex: number, colIndex: number): string {
	return `${rowIndex}:${colIndex}`;
}

export function gridSelectHighlightKeys(rect: HallGridSelectRect | null | undefined): {
	select: Set<string>;
	blocked: Set<string>;
} {
	const select = new Set<string>();
	const blocked = new Set<string>();
	if (!rect?.cells?.length) return { select, blocked };
	for (const c of rect.cells) {
		const k = gridSelectKey(c.rowIndex, c.colIndex);
		if (c.bookable && !c.occupied) select.add(k);
		else blocked.add(k);
	}
	return { select, blocked };
}

/** Lịch: one matrix row per visible row index; cols = slot columns. */
export function buildCalendarGridMatrix(opts: {
	rows: Array<{ Id?: string; isGroup?: boolean; isBookable?: boolean; IDHall?: number; [k: string]: any }>;
	columns: Array<{ Id?: string; property: string; start: Date; end: Date; unit?: 'hour' | 'day' }>;
}): (HallGridCellRef | null)[][] {
	const cols = opts.columns || [];
	return (opts.rows || []).map((row, rowIndex) => {
		const hallId = Number(row?.IDHall || 0);
		const bookable = !!(row?.isBookable && !row?.isGroup && Number.isFinite(hallId) && hallId > 0);
		return cols.map((col, colIndex) => {
			const list = row?.[col.property];
			const occupied = Array.isArray(list) && list.length > 0;
			let from: Date;
			let to: Date;
			if (col.unit === 'hour') {
				({ from, to } = hourWindowFromTo(col.start, col.end));
			} else {
				({ from, to } = dayWindowFromTo(col.start, col.start));
			}
			return {
				rowKey: String(row?.Id ?? rowIndex),
				colKey: String(col?.Id ?? col.property),
				rowIndex,
				colIndex,
				hallId: bookable ? hallId : 0,
				from,
				to,
				occupied,
				bookable,
			};
		});
	});
}

/** Bảng: rows = days; cols = halls. */
export function buildLedgerGridMatrix(opts: {
	rows: Array<{ Id?: string; isSubtotal?: boolean; DateObj?: Date; Date?: any; [k: string]: any }>;
	columns: Array<{ Id: number; Name?: string; property: string }>;
}): (HallGridCellRef | null)[][] {
	const cols = opts.columns || [];
	return (opts.rows || []).map((row, rowIndex) => {
		const isSub = !!row?.isSubtotal;
		const day: Date | null =
			row?.DateObj instanceof Date
				? row.DateObj
				: row?.Date
					? new Date(row.Date)
					: null;
		const dayOk = !!(day && !Number.isNaN(day.getTime()));
		return cols.map((col, colIndex) => {
			const hallId = Number(col.Id);
			const bookable = !isSub && dayOk && Number.isFinite(hallId) && hallId > 0;
			const list = row?.[col.property];
			const occupied = Array.isArray(list) && list.length > 0;
			const win = dayOk ? dayWindowFromTo(day!, day!) : { from: new Date(0), to: new Date(0) };
			return {
				rowKey: String(row?.Id ?? rowIndex),
				colKey: String(col.Id),
				rowIndex,
				colIndex,
				hallId: bookable ? hallId : 0,
				from: win.from,
				to: win.to,
				occupied,
				bookable,
			};
		});
	});
}

/**
 * After rect built from index range, re-derive From/To for multi-day calendars
 * so day units use 11:00 first → 15:00 last (plan A), hours keep min/max slot ends.
 */
export function refineGridSelectWindow(rect: HallGridSelectRect, modeHint?: 'hour' | 'day'): HallGridSelectRect {
	if (!rect.payloadCells.length) return rect;
	const useHour =
		modeHint === 'hour' ||
		(modeHint !== 'day' && rect.payloadCells.some((c) => c.to.getTime() - c.from.getTime() <= 60 * 60 * 1000 + 1));
	if (useHour) {
		const from = new Date(Math.min(...rect.payloadCells.map((c) => c.from.getTime())));
		const to = new Date(Math.max(...rect.payloadCells.map((c) => c.to.getTime())));
		return { ...rect, from, to };
	}
	const days = rect.payloadCells.map((c) => c.from);
	const first = new Date(Math.min(...days.map((d) => d.getTime())));
	const last = new Date(Math.max(...days.map((d) => d.getTime())));
	const { from, to } = dayWindowFromTo(first, last);
	return { ...rect, from, to };
}
