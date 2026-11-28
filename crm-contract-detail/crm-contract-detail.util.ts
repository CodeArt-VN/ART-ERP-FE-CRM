import { isPaymentPercentComplete, paymentPercentSum } from '../opportunity-detail/modals/contract-clause.util';
import { isClosedStatus, isContractLocked, normalizeContractStatus } from '../crm-contract/crm-contract.util';
import { paymentDueClauses } from '../opportunity-detail/opportunity-flow.util';

/** Banquet contract lifecycle — Meridian Progress, mapped to ERP statuses. */
export type ContractProgressStep = {
	Code: string;
	Name: string;
	Done: boolean;
	Current: boolean;
};

export type ContractOpenIssue = {
	Code: string;
	/** i18n key, or a user-entered clause name (translate pipe passes unknown keys through). */
	Name: string;
	/** Non-translated suffix, e.g. "50%". */
	Detail?: string;
	Severity: 'High' | 'Medium' | 'Low';
	Source?: 'payment' | 'task' | 'paymentPlan' | 'party';
};

export type ContractDocumentPackItem = {
	/** i18n key: Main contract | Parent contract | Amendment | Liquidation */
	Kind: string;
	Id: number;
	Name: string;
	Status?: string;
};

export function buildContractProgressSteps(
	status?: string,
	eventDate?: string | Date | null,
	now = new Date()
): ContractProgressStep[] {
	const st = normalizeContractStatus(status);
	const order = ['Draft', 'Submitted', 'Approved', 'Signed', 'Event', 'Closed'];
	let idx = 0;
	if (st === 'Submitted') idx = 1;
	else if (st === 'Approved') idx = 2;
	else if (st === 'Signed') idx = 3;
	else if (isClosedStatus(st)) idx = 5;
	else idx = 0;

	const eventPassed = (() => {
		if (!eventDate) return false;
		const d = new Date(eventDate);
		if (Number.isNaN(d.getTime())) return false;
		return d.getTime() < now.getTime() && (st === 'Signed' || isClosedStatus(st));
	})();
	if (eventPassed && idx < 4) idx = 4;
	if (isClosedStatus(st)) idx = 5;

	const names: Record<string, string> = {
		Draft: 'Draft',
		Submitted: 'Submitted',
		Approved: 'Approved',
		Signed: 'Signed',
		Event: 'Event',
		Closed: 'Closed',
	};

	return order.map((code, i) => ({
		Code: code,
		Name: names[code],
		Done: i < idx || (i === idx && isClosedStatus(st) && code === 'Closed'),
		Current: i === idx && !isClosedStatus(st) ? true : i === idx && isClosedStatus(st) && code === 'Closed',
	}));
}

export function collectContractOpenIssues(input: {
	hasContact?: boolean;
	hasAmount?: boolean;
	clauses?: any[] | null;
}): ContractOpenIssue[] {
	const issues: ContractOpenIssue[] = [];
	const clauses = Array.isArray(input.clauses) ? input.clauses : [];

	if (!input.hasContact) {
		issues.push({ Code: 'NO_CONTACT', Name: 'Missing contact', Severity: 'High', Source: 'party' });
	}
	if (!input.hasAmount) {
		issues.push({ Code: 'NO_AMOUNT', Name: 'Missing amount', Severity: 'Medium', Source: 'party' });
	}
	if (clauses.length && !isPaymentPercentComplete(clauses)) {
		issues.push({
			Code: 'PAYMENT_PLAN',
			Name: 'Payment plan must total 100%',
			Detail: `${paymentPercentSum(clauses)}%`,
			Severity: 'High',
			Source: 'paymentPlan',
		});
	}
	for (const c of paymentDueClauses(clauses) as any[]) {
		issues.push({
			Code: `PAY_${c.Id || c.Name}`,
			Name: String(c.Name || 'Payment due'),
			Severity: String(c.PaymentStatus) === 'Due' ? 'High' : 'Medium',
			Source: 'payment',
		});
	}
	for (const c of clauses.filter((x) => x?.IsTask && x?.IsIncluded !== false)) {
		const done = ['Done', 'Completed', 'Closed'].includes(String(c.TaskStatus || c.Status || ''));
		if (!done) {
			issues.push({
				Code: `TASK_${c.Id || c.Name}`,
				Name: String(c.Name || 'Open task'),
				Severity: 'Medium',
				Source: 'task',
			});
		}
	}
	return issues;
}

/** Trigger code → i18n key (never show raw OnSign / DueDate on a vi-VN screen). */
export function triggerLabelKey(code?: string | null): string {
	switch (code) {
		case 'OnSign':
			return 'On sign';
		case 'OnPMDone':
			return 'On PM done';
		case 'OnBanquetClose':
			return 'On banquet close';
		case 'DueDate':
			return 'Due date';
		default:
			return code ? String(code) : '';
	}
}

/** Hide internal seed / wave remarks from the page title. */
export function publicContractRemark(remark?: string | null, fallback?: string | null): string {
	const r = String(remark || '').trim();
	if (!r) return String(fallback || '').trim();
	if (/\bseed\b/i.test(r) || /^wave\s*[a-z]?\b/i.test(r) || /\bTODO\b/.test(r)) {
		return String(fallback || '').trim();
	}
	return r;
}

/** 0–100 health for header gauge — rule-based, not AI. */
export function contractHealthScore(input: {
	status?: string;
	hasContact?: boolean;
	hasAmount?: boolean;
	clauseCount?: number;
	paymentOk?: boolean;
	openIssueCount?: number;
}): { score: number; label: string; color: string } {
	let score = 10;
	if (input.hasContact) score += 15;
	if (input.hasAmount) score += 15;
	if ((input.clauseCount || 0) > 0) score += 15;
	if (input.paymentOk) score += 20;
	const st = normalizeContractStatus(input.status);
	if (st === 'Submitted') score += 5;
	if (st === 'Approved') score += 10;
	if (st === 'Signed') score += 25;
	if (isClosedStatus(st)) score += 20;
	if (isContractLocked(st) && st === 'Signed') {
		/* already counted */
	}
	score -= Math.min(30, (input.openIssueCount || 0) * 6);
	score = Math.max(0, Math.min(100, Math.round(score)));

	let label = 'Needs attention';
	let color = 'warning';
	if (score >= 80) {
		label = 'Healthy';
		color = 'success';
	} else if (score >= 55) {
		label = 'On track';
		color = 'primary';
	} else if (score < 40) {
		label = 'At risk';
		color = 'danger';
	}
	return { score, label, color };
}

export function buildDocumentPack(input: {
	contract?: { Id?: number; Name?: string; Status?: string; RefContractID?: number | null } | null;
	parent?: { Id?: number; Name?: string; Status?: string } | null;
	amendments?: Array<{ Id?: number; Name?: string; Status?: string }> | null;
}): ContractDocumentPackItem[] {
	const pack: ContractDocumentPackItem[] = [];
	const c = input.contract;
	if (c?.Id) {
		const closed = isClosedStatus(c.Status);
		pack.push({
			Kind: closed ? 'Liquidation' : 'Main contract',
			Id: c.Id,
			Name: String(c.Name || `Contract #${c.Id}`),
			Status: c.Status,
		});
	}
	if (input.parent?.Id) {
		pack.push({
			Kind: 'Parent contract',
			Id: input.parent.Id,
			Name: String(input.parent.Name || `Contract #${input.parent.Id}`),
			Status: input.parent.Status,
		});
	}
	for (const a of input.amendments || []) {
		if (!a?.Id) continue;
		pack.push({
			Kind: 'Amendment',
			Id: a.Id,
			Name: String(a.Name || `Amendment #${a.Id}`),
			Status: a.Status,
		});
	}
	return pack;
}
