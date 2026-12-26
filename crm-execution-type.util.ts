/** Helpers for contract-template order type / work classification. */

export const EXECUTION_ORDER_TYPE_CODE = 'ExecutionOrderType';

export type SysTypeRow = {
	Id: number;
	IDParent?: number | null;
	Code?: string;
	Name?: string;
	Sort?: number | null;
};

export type ClauseNode = {
	Id?: number;
	IDParent?: number | null;
	IDExecutionType?: number | null;
};

export function childrenOf(types: SysTypeRow[], parentId: number | null | undefined): SysTypeRow[] {
	if (!parentId) return [];
	return (types || [])
		.filter((row) => Number(row.IDParent) === Number(parentId))
		.sort((a, b) => (Number(a.Sort) || 0) - (Number(b.Sort) || 0) || Number(a.Id) - Number(b.Id));
}

export function findTypeByCode(types: SysTypeRow[], code: string): SysTypeRow | undefined {
	return (types || []).find((row) => row.Code === code);
}

export function findRootClause(clauses: ClauseNode[], parentId: number | null | undefined): ClauseNode | null {
	if (!parentId) return null;
	const byId = new Map((clauses || []).map((row) => [Number(row.Id), row]));
	let current = byId.get(Number(parentId)) || null;
	const seen = new Set<number>();
	while (current?.IDParent) {
		const id = Number(current.Id);
		if (seen.has(id)) return current;
		seen.add(id);
		current = byId.get(Number(current.IDParent)) || current;
		if (!current?.IDParent) break;
	}
	return current;
}

export function isRootTask(parentId: number | null | undefined): boolean {
	return !parentId;
}

export function findAncestorOrderTypeId(
	types: SysTypeRow[],
	clauses: ClauseNode[],
	parentId: number | null | undefined
): number | null {
	const catalog = findTypeByCode(types, EXECUTION_ORDER_TYPE_CODE);
	if (!catalog || !parentId) return null;
	const byId = new Map((clauses || []).map((row) => [Number(row.Id), row]));
	let current = byId.get(Number(parentId)) || null;
	const seen = new Set<number>();
	while (current) {
		const id = Number(current.Id);
		if (seen.has(id)) return null;
		seen.add(id);
		const typeId = Number(current.IDExecutionType) || 0;
		if (typeId) {
			const type = (types || []).find((row) => Number(row.Id) === typeId);
			if (type && Number(type.IDParent) === Number(catalog.Id)) return Number(type.Id);
			const parentType = type ? (types || []).find((row) => Number(row.Id) === Number(type.IDParent)) : null;
			if (parentType && Number(parentType.IDParent) === Number(catalog.Id)) return Number(parentType.Id);
		}
		current = current.IDParent ? byId.get(Number(current.IDParent)) || null : null;
	}
	return null;
}

export function isOrderLevelTask(
	types: SysTypeRow[],
	clauses: ClauseNode[],
	parentId: number | null | undefined
): boolean {
	return !findAncestorOrderTypeId(types, clauses, parentId);
}

export function executionTypeOptions(
	types: SysTypeRow[],
	clauses: ClauseNode[],
	parentId: number | null | undefined
): SysTypeRow[] {
	const rootType = findTypeByCode(types, EXECUTION_ORDER_TYPE_CODE);
	if (!rootType) return [];
	const orderTypeId = findAncestorOrderTypeId(types, clauses, parentId);
	if (!orderTypeId) return childrenOf(types, rootType.Id);
	return childrenOf(types, orderTypeId);
}

export function workClassificationRows(
	types: SysTypeRow[]
): Array<SysTypeRow & { OrderTypeId: number; OrderTypeName: string }> {
	const rootType = findTypeByCode(types, EXECUTION_ORDER_TYPE_CODE);
	if (!rootType) return [];
	const orders = childrenOf(types, rootType.Id);
	const rows: Array<SysTypeRow & { OrderTypeId: number; OrderTypeName: string }> = [];
	for (const order of orders) {
		for (const child of childrenOf(types, order.Id)) {
			rows.push({
				...child,
				OrderTypeId: Number(order.Id),
				OrderTypeName: order.Name || order.Code || '',
			});
		}
	}
	return rows;
}

export function companyBranches(branches: any[]): any[] {
	return (branches || []).filter((row) => row?.Type === 'Company' && !row?.IsDeleted);
}

export const EXECUTING_UNIT_SHOWING_TYPE = '[Department,OfficeCenter]';

export function companyBranchTreeConfig(selectedBranchId?: number | null) {
	return {
		showingType: 'Company',
		selectedBranch: selectedBranchId || undefined,
		showingMode: 'showAll' as const,
	};
}

export function executingUnitBranchTreeConfig(companyId?: number | null) {
	return {
		selectedBranch: companyId || undefined,
		showingMode: 'showSelectedAndChildren' as const,
		showingType: EXECUTING_UNIT_SHOWING_TYPE,
	};
}

export function executingUnitsUnderCompany(branches: any[], companyId: number | null | undefined): any[] {
	if (!companyId) return [];
	const list = branches || [];
	const childrenOfBranch = (id: number) => list.filter((row) => Number(row.IDParent) === Number(id));
	const out: any[] = [];
	const walk = (id: number) => {
		for (const child of childrenOfBranch(id)) {
			if (child.Type === 'Department' || child.Type === 'OfficeCenter') out.push(child);
			walk(Number(child.Id));
		}
	};
	walk(Number(companyId));
	return out.sort((a, b) => String(a.Name || '').localeCompare(String(b.Name || '')));
}

export function companyIdOfBranch(branches: any[], branchId: number | null | undefined): number | null {
	if (!branchId) return null;
	const byId = new Map((branches || []).map((row) => [Number(row.Id), row]));
	let current = byId.get(Number(branchId));
	const seen = new Set<number>();
	while (current) {
		if (current.Type === 'Company') return Number(current.Id);
		const id = Number(current.Id);
		if (seen.has(id) || !current.IDParent) break;
		seen.add(id);
		current = byId.get(Number(current.IDParent));
	}
	return null;
}

export function taskTypeFromMilestone(isMilestone: boolean): 'Task' | 'Milestone' {
	return isMilestone ? 'Milestone' : 'Task';
}

export function isMilestoneTask(taskType: string | null | undefined): boolean {
	return taskType !== 'Task';
}
