/** CRMServiceType: 2-level SYS_Type tree; opportunity IDType stores a leaf Id only. */

export function normalizeTypeId(id: unknown): number | null {
	if (id == null || id === '') return null;
	const n = Number(id);
	return Number.isFinite(n) ? n : null;
}

/** True when another row in the same set lists this node as IDParent (same rule as BE IsLeaf). */
export function isCrmServiceTypeParent(types: { Id?: unknown; IDParent?: unknown }[], node: { Id?: unknown }): boolean {
	const nodeId = normalizeTypeId(node?.Id);
	if (nodeId == null) return false;
	return (types || []).some((t) => normalizeTypeId(t?.IDParent) === nodeId);
}

/** Leaf rows only (L2 under CRMServiceType), from any flat descendant list. */
export function crmServiceTypeLeaves(types: any[]): any[] {
	return (types || []).filter((t) => normalizeTypeId(t?.Id) != null && !isCrmServiceTypeParent(types, t));
}

/** Parent category names above a node (skips the CRMServiceType root row when present). */
export function crmServiceTypeParentNames(typeById: Map<number, any>, node: { Id?: unknown; IDParent?: unknown }, rootId?: number | null): string[] {
	const names: string[] = [];
	let parentId = normalizeTypeId(node?.IDParent);
	const stopAt = rootId != null ? rootId : null;
	while (parentId != null) {
		if (stopAt != null && parentId === stopAt) break;
		const parent = typeById.get(parentId);
		if (!parent) break;
		if (parent.Code !== 'CRMServiceType' && !isCrmServiceTypeRootLabel(parent.Name)) {
			names.unshift(parent.Name || '');
		}
		parentId = normalizeTypeId(parent.IDParent);
	}
	return names.filter(Boolean);
}

function typeByIdMap(types: any[]): Map<number, any> {
	const map = new Map<number, any>();
	(types || []).forEach((t) => {
		const id = normalizeTypeId(t?.Id);
		if (id != null) map.set(id, t);
	});
	return map;
}

const CRM_SERVICE_TYPE_ROOT_LABEL = /^crm\s*service\s*type$/i;

function isCrmServiceTypeRootLabel(value: unknown): boolean {
	const s = String(value || '').trim();
	return !s ? false : s === 'CRMServiceType' || CRM_SERVICE_TYPE_ROOT_LABEL.test(s);
}

function asTypeById(typeById?: Map<number, any> | any[]): Map<number, any> {
	if (typeById instanceof Map) return typeById;
	return typeByIdMap(typeById || []);
}

/** Display name for read-only chips — last two path segments, root label omitted. */
export function crmServiceTypeDisplayName(node: any, typeById?: Map<number, any> | any[], rootId?: number | null): string {
	if (!node) return '';
	if (node.Code === 'CRMServiceType' || isCrmServiceTypeRootLabel(node.Name)) return '';
	const levels = node.levels as string[] | undefined;
	let chain: string[] = [];
	if (levels?.length) {
		const tail = node.Name || '';
		chain = levels.filter((level) => level && !isCrmServiceTypeRootLabel(level));
		if (tail && chain[chain.length - 1] !== tail) chain.push(tail);
	} else {
		const parents = crmServiceTypeParentNames(asTypeById(typeById), node, rootId);
		chain = [...parents, node.Name || ''];
	}
	chain = chain.filter((level) => level && !isCrmServiceTypeRootLabel(level));
	if (chain.length > 2) chain = chain.slice(-2);
	return chain.join(' › ');
}

/**
 * Flat leaf options with path labels — for datatable filters / chips that are not tree ng-select.
 * Prefer {@link crmServiceTypeTreeOptions} on deal-detail pickers.
 */
export function crmServiceTypePickerOptions(leaves: any[], allTypes: any[], rootId?: number | null): any[] {
	const byId = typeByIdMap(allTypes || []);
	return (leaves || []).map((leaf) => ({
		...leaf,
		Name: crmServiceTypeDisplayName(leaf, byId, rootId),
	}));
}

/**
 * ng-select tree dataSource from getType(..., true) / buildFlatTree (keeps `levels`).
 * Parent rows are disabled so only leaves can be chosen for IDType.
 */
export function crmServiceTypeTreeOptions(allTypes: any[]): any[] {
	const all = (allTypes || []).filter((t) => t?.Code !== 'CRMServiceType' && !isCrmServiceTypeRootLabel(t?.Name));
	return all.map((t) => ({
		...t,
		disabled: isCrmServiceTypeParent(all, t),
	}));
}

export function findCrmServiceTypeById(id: unknown, ...lists: any[][]): any | undefined {
	const nid = normalizeTypeId(id);
	if (nid == null) return undefined;
	for (const list of lists) {
		const hit = (list || []).find((t) => normalizeTypeId(t?.Id) === nid);
		if (hit) return hit;
	}
	return undefined;
}

/** Split getType(..., true) result into tree picker + leaf helpers. */
export function partitionCrmServiceTypeTree(
	serviceTypes: any[],
	crmServiceTypeRootId?: number | null
): {
	all: any[];
	leaves: any[];
	/** Indent tree for app-form-control treeConfig.isTree */
	treeOptions: any[];
	/** Flat path labels (list filters) */
	pickerOptions: any[];
} {
	const all = serviceTypes || [];
	const leaves = crmServiceTypeLeaves(all);
	return {
		all,
		leaves,
		treeOptions: crmServiceTypeTreeOptions(all),
		pickerOptions: crmServiceTypePickerOptions(leaves, all, crmServiceTypeRootId ?? undefined),
	};
}
