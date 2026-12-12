import { Component, ChangeDetectorRef, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, FormControl, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AlertController, LoadingController, NavController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { ContractClauseService } from 'src/app/services/crm/contract-clause.service';
import {
	CRM_ContactProvider,
	CRM_ContractProvider,
	CRM_OpportunityProvider,
	LIST_ContractTemplateProvider,
	SALE_QuotationProvider,
} from 'src/app/services/static/services.service';
import { clauseDepthMap } from '../deal-detail/deal-flow.util';
import { CONTRACT_TRIGGER_TYPES, isPaymentPercentComplete, paymentPercentSum } from '../deal-detail/modals/contract-clause.util';
import { contractStatusColor, isContractLocked } from '../crm-contract/crm-contract.util';
import {
	buildContractProgressSteps,
	buildDocumentPack,
	collectContractOpenIssues,
	ContractDocumentPackItem,
	ContractOpenIssue,
	ContractProgressStep,
	contractHealthScore,
	publicContractRemark,
	triggerLabelKey,
} from './crm-contract-detail.util';

@Component({
	selector: 'app-crm-contract-detail',
	templateUrl: './crm-contract-detail.page.html',
	styleUrls: ['./crm-contract-detail.page.scss'],
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	providers: [ContractClauseService],
})
export class CrmContractDetailPage extends PageBase {
	clauseList: any[] = [];
	templateList: any[] = [];
	selectedTemplateId: number = null;
	contactList: any[] = [];
	opportunityList: any[] = [];
	quotationList: any[] = [];
	editingClause: any = null;
	/** Cached parent options for the clause edit box (no array allocation in template). */
	parentOptionList: any[] = [];
	canEditClauses = false;
	clauseBusy = false;
	triggerTypes = CONTRACT_TRIGGER_TYPES;
	contractStatusColor = contractStatusColor;
	triggerLabelKey = triggerLabelKey;
	/** Title subtitle: user remark without internal seed text; falls back to the SYS_Form remark. */
	titleRemark = '';
	/** Existing Id requested but the record could not be loaded (after one retry). */
	loadFailed = false;
	private _loadRetried = false;
	private _lookupsReady = false;
	relatedAmendments: any[] = [];
	parentContract: any = null;

	/** Cached intel — never rebuild arrays inside template getters (hang risk). */
	intelHealth: { score: number; label: string; color: string } = { score: 0, label: 'Needs attention', color: 'warning' };
	intelIssues: ContractOpenIssue[] = [];
	intelSteps: ContractProgressStep[] = [];
	intelDocs: ContractDocumentPackItem[] = [];
	paymentPercentTotal = 0;
	paymentPercentOk = true;
	private _clauseDepth = new Map<number, number>();
	private _relationsLoading = false;

	public contractClauseService = inject(ContractClauseService);

	constructor(
		public pageProvider: CRM_ContractProvider,
		public contactProvider: CRM_ContactProvider,
		public opportunityProvider: CRM_OpportunityProvider,
		public quotationProvider: SALE_QuotationProvider,
		public contractTemplateProvider: LIST_ContractTemplateProvider,
		public env: EnvService,
		public navCtrl: NavController,
		public route: ActivatedRoute,
		public alertCtrl: AlertController,
		public formBuilder: FormBuilder,
		public cdr: ChangeDetectorRef,
		public loadingController: LoadingController
	) {
		super();
		this.pageConfig.isDetailPage = true;

		this.formGroup = formBuilder.group({
			IDBranch: [this.env.selectedBranch],
			Id: new FormControl({ value: '', disabled: true }),
			Code: [''],
			Name: ['', Validators.required],
			IDContact: [null],
			IDOpportunity: [null],
			IDQuotation: [null],
			RefContractID: [null],
			ContractDate: [''],
			EventDate: [''],
			EndDate: [''],
			NumberOfGuests: [null],
			Amount: [null],
			Remark: [''],
			IsDisabled: new FormControl({ value: '', disabled: true }),
			IsDeleted: new FormControl({ value: '', disabled: true }),
			CreatedBy: new FormControl({ value: '', disabled: true }),
			CreatedDate: new FormControl({ value: '', disabled: true }),
			ModifiedBy: new FormControl({ value: '', disabled: true }),
			ModifiedDate: new FormControl({ value: '', disabled: true }),
		});
	}

	get contractStatus(): string {
		return String(this.item?.Status || 'Draft');
	}

	get isLocked(): boolean {
		return isContractLocked(this.contractStatus);
	}

	private computeCanEditClauses(): boolean {
		return !!this.pageConfig?.canEdit && !this.isLocked && ['Draft', 'Unapproved', 'New', ''].includes(this.contractStatus);
	}

	depthOf(row: any): number {
		return this._clauseDepth.get(row?.Id) || 0;
	}

	private buildParentOptions(excludeId?: number): any[] {
		return (this.clauseList || []).filter((c) => c?.Id && c.Id !== excludeId);
	}

	refreshIntel(): void {
		this.titleRemark = publicContractRemark(this.formGroup?.getRawValue?.()?.Remark ?? this.item?.Remark, this.pageConfig?.pageRemark);
		this.canEditClauses = this.computeCanEditClauses();
		this.paymentPercentTotal = paymentPercentSum(this.clauseList);
		this.paymentPercentOk = isPaymentPercentComplete(this.clauseList);
		this._clauseDepth = clauseDepthMap(this.clauseList);
		this.intelIssues = collectContractOpenIssues({
			hasContact: !!(this.formGroup?.getRawValue?.()?.IDContact ?? this.item?.IDContact),
			hasAmount: Number(this.formGroup?.getRawValue?.()?.Amount ?? this.item?.Amount) > 0,
			clauses: this.clauseList,
		});
		this.intelHealth = contractHealthScore({
			status: this.contractStatus,
			hasContact: !!(this.formGroup?.getRawValue?.()?.IDContact ?? this.item?.IDContact),
			hasAmount: Number(this.formGroup?.getRawValue?.()?.Amount ?? this.item?.Amount) > 0,
			clauseCount: this.clauseList?.length || 0,
			paymentOk: this.paymentPercentOk,
			openIssueCount: this.intelIssues.length,
		});
		// Prefer loaded clauses; fall back to BE-enriched _L1Tasks on the contract item.
		const progressSource = this.clauseList?.length ? this.clauseList : this.item?._L1Tasks || [];
		this.intelSteps = buildContractProgressSteps(progressSource);
		this.intelDocs = buildDocumentPack({
			contract: this.item,
			parent: this.parentContract,
			amendments: this.relatedAmendments,
		});
	}

	preLoadData(event?: any): void {
		// Do not block first paint on big lookups — load page first, then fills.
		this._loadRetried = false;
		super.preLoadData(event);
		const q = { Take: 100, Skip: 0, IsDisabled: 'skipped' };
		Promise.all([
			this.contactProvider.read({ ...q, SortBy: '[Name]' }, true).catch(() => ({ data: [] })),
			this.opportunityProvider.read({ ...q, SortBy: '[Name]' }, true).catch(() => ({ data: [] })),
			this.quotationProvider.read({ ...q, SortBy: '[Name]' }, true).catch(() => ({ data: [] })),
			this.contractTemplateProvider.read({ ...q, SortBy: '[Name]' }, true).catch(() => ({ data: [] })),
		])
			.then((results) => {
				const [contacts, opportunities, quotations, templates] = results as { data?: any[] }[];
				this.contactList = contacts?.data || [];
				this.opportunityList = opportunities?.data || [];
				this.quotationList = quotations?.data || [];
				this.templateList = templates?.data || [];
				const wedding = this.templateList.find((t) => t.Code === 'CRM_WEDDING_STD');
				if (wedding) this.selectedTemplateId = wedding.Id;
				else if (this.templateList.length) this.selectedTemplateId = this.templateList[0].Id;
				this.cdr.markForCheck();
				this._lookupsReady = true;
				this.ensureSelectedLookups().catch(() => {});
			})
			.catch(() => {});
	}

	/** Lookups are capped (Take 100): make sure the record's own Contact / Opportunity / Quotation is in the list, otherwise ng-select shows a blank value. */
	async ensureSelectedLookups(): Promise<void> {
		if (!this._lookupsReady || !this.item?.Id) return;
		const raw = this.formGroup?.getRawValue?.() || {};
		const jobs: [string, any[], any, number][] = [
			['contactList', this.contactList, this.contactProvider, Number(raw.IDContact || this.item.IDContact || 0)],
			['opportunityList', this.opportunityList, this.opportunityProvider, Number(raw.IDOpportunity || this.item.IDOpportunity || 0)],
			['quotationList', this.quotationList, this.quotationProvider, Number(raw.IDQuotation || this.item.IDQuotation || 0)],
		];
		let changed = false;
		for (const [key, list, provider, id] of jobs) {
			if (!id || list.some((x) => x?.Id === id)) continue;
			const row = await provider.getAnItem(id).catch(() => null);
			if (row?.Id) {
				this[key] = [row, ...list];
				changed = true;
			}
		}
		if (changed) this.cdr.markForCheck();
	}

	loadedData(event?: any, ignoredFromGroup?: boolean): void {
		// PageBase turns a failed GET into a blank "new" record. For an existing Id retry once instead of
		// showing an empty form that looks like a new contract.
		const wantedId = Number(this.id || 0);
		if (wantedId > 0 && !this.item?.Id && !this._loadRetried) {
			this._loadRetried = true;
			this.item = null;
			this.pageConfig.showSpinner = true;
			setTimeout(() => this.loadAnItem(null), 600);
			return;
		}
		super.loadedData(event, ignoredFromGroup);
		if (this.isLocked) {
			this.formGroup.disable({ emitEvent: false });
		}
		this.loadFailed = wantedId > 0 && !this.item?.Id;
		if (!this.item?.Id) {
			this.clauseList = [];
			this.relatedAmendments = [];
			this.parentContract = null;
			this.refreshIntel();
			return;
		}
		this.refreshIntel();
		this.ensureSelectedLookups().catch(() => {});
		this.loadClauses().catch(() => {});
		// Defer related docs — never block first paint / never re-enter pageProvider.read sync with detail load.
		setTimeout(() => this.loadDocumentRelations().catch(() => {}), 0);
	}

	async loadDocumentRelations(): Promise<void> {
		const id = Number(this.item?.Id || 0);
		if (!id || this._relationsLoading) return;
		this._relationsLoading = true;
		const refId = Number(this.item?.RefContractID || 0);
		try {
			const childrenPromise = this.pageProvider.read({ Take: 20, Skip: 0, RefContractID: id, ForceRefresh: true } as any, true).catch(() => ({ data: [] }));
			const parentPromise = refId > 0 && refId !== id ? this.pageProvider.getAnItem(refId).catch(() => null) : Promise.resolve(null);
			const timeout = new Promise<{ timedOut: true }>((resolve) => setTimeout(() => resolve({ timedOut: true }), 8000));
			const raced = await Promise.race([Promise.all([childrenPromise, parentPromise]).then(([children, parentRes]) => ({ children, parentRes })), timeout]);
			if ((raced as any).timedOut) {
				return;
			}
			const { children, parentRes } = raced as { children: any; parentRes: any };
			this.relatedAmendments = children?.data || [];
			this.parentContract = parentRes || null;
			this.refreshIntel();
			this.cdr.markForCheck();
		} catch {
			this.relatedAmendments = [];
			this.parentContract = null;
			this.refreshIntel();
		} finally {
			this._relationsLoading = false;
		}
	}

	async saveChange() {
		if (this.isLocked) return;
		await super.saveChange2();
		this.refreshIntel();
	}

	async loadClauses(): Promise<void> {
		const id = Number(this.item?.Id || 0);
		if (!id) {
			this.clauseList = [];
			this.refreshIntel();
			return;
		}
		try {
			this.clauseList = await this.contractClauseService.listByContract(id);
			this.refreshIntel();
			this.cdr.markForCheck();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || 'Cannot get data', 'danger');
		}
	}

	addClause(): void {
		if (!this.canEditClauses || !this.item?.Id) return;
		this.parentOptionList = this.buildParentOptions();
		this.editingClause = {
			Id: 0,
			IDContract: this.item.Id,
			IDParent: null,
			Name: '',
			ClauseNo: '',
			ContentHtml: '',
			IsTask: false,
			IsPaymentTerm: false,
			IsIncluded: true,
			TriggerType: 'OnSign',
			Percent: null,
			OffsetDays: 0,
			Sort: (this.clauseList?.length || 0) + 1,
		};
	}

	startEditClause(row: any): void {
		if (!this.canEditClauses || !row) return;
		this.parentOptionList = this.buildParentOptions(row.Id);
		this.editingClause = { ...row };
	}

	cancelEditClause(): void {
		this.editingClause = null;
	}

	async saveClause(): Promise<void> {
		if (!this.editingClause || this.clauseBusy) return;
		const name = String(this.editingClause.Name || '').trim();
		if (!name) {
			this.env.showMessage('Name is required', 'warning');
			return;
		}
		this.clauseBusy = true;
		try {
			const body = {
				...this.editingClause,
				IDContract: this.item.Id,
				Name: name,
				Id: this.editingClause.Id > 0 ? this.editingClause.Id : null,
			};
			const res: any = await this.contractClauseService.upsert(body);
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Saving completed!', 'success');
			this.editingClause = null;
			await this.loadClauses();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		} finally {
			this.clauseBusy = false;
		}
	}

	async deleteClause(row: any, ev?: Event): Promise<void> {
		ev?.stopPropagation?.();
		if (!this.canEditClauses || !row?.Id || this.clauseBusy) return;
		try {
			await this.env.showPrompt('Do you want to delete?', row.Name, 'Delete');
		} catch {
			return;
		}
		this.clauseBusy = true;
		try {
			await this.contractClauseService.delete(row.Id);
			this.env.showMessage('DELETE_RESULT_SUCCESS', 'success');
			await this.loadClauses();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.clauseBusy = false;
	}

	async applyTemplate(): Promise<void> {
		if (!this.canEditClauses || !this.item?.Id) return;
		if (!this.selectedTemplateId) {
			this.env.showMessage('Please select a template', 'warning');
			return;
		}
		if (this.clauseList.length) {
			try {
				await this.env.showPrompt('Replace existing clauses with template?', null, 'Apply template', 'Apply', 'Cancel');
			} catch {
				return;
			}
		}
		this.clauseBusy = true;
		try {
			const res: any = await this.contractClauseService.copyFromTemplate(this.item.Id, this.selectedTemplateId, true);
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Saving completed!', 'success');
			await this.loadClauses();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		} finally {
			this.clauseBusy = false;
		}
	}

	openDocument(doc: ContractDocumentPackItem): void {
		if (!doc?.Id || doc.Id === this.item?.Id) return;
		this.nav('/crm-contract/' + doc.Id, 'forward');
	}
}
