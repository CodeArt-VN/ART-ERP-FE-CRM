/** Contract list + L1 task progress helpers (shared with detail). */

export type ContractListRow = {
	Status?: string;
	EventDate?: string | Date | null;
	EndDate?: string | Date | null;
	IDContact?: number | null;
	_L1Tasks?: ContractTaskClause[] | null;
};

/** Progress step from contract L1 IsTask clauses (not approval Status). */
export type ContractProgressStep = {
	Code: string;
	Name: string;
	Done: boolean;
	Current: boolean;
	Id?: number;
};

export type ContractTaskClause = {
	Id?: number;
	IDParent?: number | null;
	Code?: string;
	Name?: string;
	Sort?: number | null;
	IsTask?: boolean;
	IsIncluded?: boolean;
	IDPMTask?: number | null;
	TaskStatus?: string | null;
	TaskProgress?: number | null;
	TaskIsOpen?: boolean | null;
	/** Fallback when BE has not joined PM yet. */
	Status?: string | null;
};

const DONE_TASK_STATUSES = new Set(['Done', 'Completed', 'Closed', 'Finish', 'Finished', 'Skipped']);

export function contractStatusColor(status?: string): string {
	switch (status) {
		case 'Draft':
		case 'New':
		case 'Unapproved':
			return 'medium';
		case 'Submitted':
			return 'warning';
		case 'Approved':
			return 'success';
		case 'Signed':
			return 'primary';
		case 'Liquidated':
		case 'Canceled':
		case 'Cancelled':
			return 'dark';
		default:
			return 'medium';
	}
}

export function isContractLocked(status?: string): boolean {
	const s = String(status || '');
	return s === 'Signed' || s === 'Canceled' || s === 'Cancelled' || s === 'Liquidated';
}

/** Header and clauses stay editable only before submit, or after disapprove. Amendment is a new Draft. */
export function isContractFormEditable(status?: string): boolean {
	const s = String(status || '').trim();
	return !s || s === 'Draft' || s === 'New' || s === 'Unapproved';
}

export function normalizeContractStatus(status?: string): string {
	return String(status || 'Draft').trim() || 'Draft';
}

export function isClosedStatus(status?: string): boolean {
	const s = normalizeContractStatus(status);
	return s === 'Liquidated' || s === 'Canceled' || s === 'Cancelled';
}

/** Contact rows keyed by Id for the name lookups of the list. */
export function indexById<T extends { Id?: number }>(rows: T[]): { [id: number]: T } {
	const map: { [id: number]: T } = {};
	(rows || []).forEach((r) => (map[r.Id] = r));
	return map;
}

/** Distinct, not yet known ids of one column; used to load only the missing contacts. */
export function missingIds(rows: any[], property: string, known: { [id: number]: any }): number[] {
	const set = new Set<number>();
	(rows || []).forEach((r) => {
		const id = r?.[property];
		if (id && !known[id]) set.add(id);
	});
	return Array.from(set);
}

/** Open deal-style overdue: event date already behind today and not closed. */
export function isContractOverdue(i: { Status?: string; EventDate?: any }, now: Date = new Date()): boolean {
	if (!i || isClosedStatus(i.Status) || !i.EventDate) return false;
	const event = new Date(i.EventDate);
	if (isNaN(event.getTime())) return false;
	const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
	return event.getTime() < startOfToday;
}

/** Root IsTask rows = task list level 1 for contract progress. */
export function selectL1TaskClauses(clauses?: ContractTaskClause[] | null): ContractTaskClause[] {
	return (clauses || [])
		.filter((c) => c && c.IsIncluded !== false && c.IsTask === true && (c.IDParent == null || c.IDParent === undefined))
		.sort((a, b) => (a.Sort ?? 9999) - (b.Sort ?? 9999) || (a.Id || 0) - (b.Id || 0));
}

export function isContractTaskDone(clause?: ContractTaskClause | null): boolean {
	if (!clause) return false;
	const st = String(clause.TaskStatus || clause.Status || '').trim();
	if (DONE_TASK_STATUSES.has(st)) return true;
	const progress = Number(clause.TaskProgress);
	if (!Number.isNaN(progress) && progress >= 100) return true;
	return false;
}

/**
 * Progress chain from L1 IsTask clauses.
 * Current = first not-done; when all done the last stays Current+Done.
 */
export function buildContractProgressSteps(clauses?: ContractTaskClause[] | null): ContractProgressStep[] {
	const l1 = selectL1TaskClauses(clauses);
	if (!l1.length) return [];

	const doneFlags = l1.map((c) => isContractTaskDone(c));
	let currentIdx = doneFlags.findIndex((d) => !d);
	if (currentIdx < 0) currentIdx = l1.length - 1;

	return l1.map((c, i) => ({
		Id: c.Id,
		Code: String(c.Code || c.Id || i + 1),
		Name: String(c.Name || c.Code || `Task ${i + 1}`),
		Done: doneFlags[i] || i < currentIdx,
		Current: i === currentIdx,
	}));
}

/**
 * Fill list-row view fields: customer name + L1 task bar (_Tasks / _Task).
 * `_L1Tasks` comes from BE getCustom; falls back to empty when missing.
 */
export function applyContractRowViews(
	rows: any[],
	maps: {
		contactById: { [id: number]: any };
	}
): void {
	(rows || []).forEach((i) => {
		i._Customer = maps.contactById[i.IDContact]?.Name || '';
		const tasks = selectL1TaskClauses(i._L1Tasks || []);
		const steps = buildContractProgressSteps(tasks);
		i._Tasks = tasks.map((t, idx) => {
			const step = steps[idx];
			return {
				...t,
				Done: !!step?.Done,
				Current: !!step?.Current,
			};
		});
		i._Task = i._Tasks.find((t: any) => t.Current) || null;
		i._TaskLabel = i._Task?.Name || null;
	});
}
