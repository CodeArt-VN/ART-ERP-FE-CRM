import { Component, ChangeDetectorRef, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, FormControl, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AlertController, LoadingController, NavController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { ContractClauseService } from 'src/app/services/crm/contract-clause.service';
import {
	CRM_OpportunityProvider,
	LIST_ContractTemplateProvider,
	SALE_QuotationProvider,
} from 'src/app/services/static/services.service';
import { CRM_ContactService } from '../.services/contact.service';
import { CRM_ContractService } from '../.services/contract.service';
import { clauseDepthMap } from '../deal-detail/deal-flow.util';
import { CLAUSE_TASK_TYPES, CONTRACT_TRIGGER_TYPES, clauseDateOnly, isPaymentPercentComplete, paymentPercentSum } from '../deal-detail/modals/contract-clause.util';
import { contractStatusColor, isContractFormEditable } from '../crm-contract/crm-contract.util';
import {
	buildContractProgressSteps,
	buildDocumentPack,
	collectContractOpenIssues,
	CONTRACT_ALWAYS_RETURN_PROPS,
	CONTRACT_CONTACT_LOOKUP_TAKE,
	ContractDocumentPackItem,
	ContractOpenIssue,
	ContractProgressStep,
	contractActionVisibility,
	contractHealthScore,
	publicContractRemark,
	resolveStatusAfterSave,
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
	editingClause: any = null;
	/** Cached parent options for the clause edit box (no array allocation in template). */
	parentOptionList: any[] = [];
	canEditClauses = false;
	clauseBusy = false;
	actionBusy = false;
	triggerTypes = CONTRACT_TRIGGER_TYPES;
	taskTypes = CLAUSE_TASK_TYPES;
	contractStatusColor = contractStatusColor;
	triggerLabelKey = triggerLabelKey;
	/** Title subtitle: user remark without internal seed text; falls back to the SYS_Form remark. */
	titleRemark = '';
	/** Existing Id requested but the record could not be loaded (after one retry). */
	loadFailed = false;
	private _loadRetried = false;
	relatedAmendments: any[] = [];
	parentContract: any = null;
	opportunityLabel = '';
	quotationLabel = '';

	/** Cached intel — never rebuild arrays inside template getters (hang risk). */
	intelHealth: { score: number; label: string; color: string } = { score: 0, label: 'Needs attention', color: 'warning' };
	intelIssues: ContractOpenIssue[] = [];
	intelSteps: ContractProgressStep[] = [];
	intelDocs: ContractDocumentPackItem[] = [];
	paymentPercentTotal = 0;
	paymentPercentOk = true;
	private _clauseDepth = new Map<number, number>();
	private _relationsLoading = false;

	clauseContentForm;
	_ContactDataSource = this.buildSelectDataSource((term) =>
		this.contactProvider.searchForContract({
			Take: CONTRACT_CONTACT_LOOKUP_TAKE,
			Skip: 0,
			Keyword: term,
		})
	);

	public contractClauseService = inject(ContractClauseService);

	constructor(
		public pageProvider: CRM_ContractService,
		public contactProvider: CRM_ContactService,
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
		this.subscriptions.push(
			this.route.paramMap.subscribe((params) => {
				const routeId = Number(params.get('id') || 0);
				if (routeId > 0) this.reloadIfRouteChanged(routeId);
			})
		);
		this.alwaysReturnProps = [...CONTRACT_ALWAYS_RETURN_PROPS];

		this.clauseContentForm = formBuilder.group({
			ContentHtml: [''],
		});

		this.formGroup = formBuilder.group({
			IDBranch: [this.env.selectedBranch],
			Id: new FormControl({ value: '', disabled: true }),
			Code: [''],
			Name: ['', Validators.required],
			Status: new FormControl({ value: 'Draft', disabled: true }),
			IDContact: [null],
			// System linkage — not free-edit picks (seeded from Deal / amendment / quote flow).
			IDOpportunity: new FormControl({ value: null, disabled: true }),
			IDQuotation: new FormControl({ value: null, disabled: true }),
			RefContractID: new FormControl({ value: null, disabled: true }),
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
		return String(this.formGroup?.getRawValue?.()?.Status || this.item?.Status || 'Draft');
	}

	get isLocked(): boolean {
		return !isContractFormEditable(this.contractStatus);
	}

	private applyFormLock(): void {
		if (!this.formGroup) return;
		if (this.isLocked) {
			this.formGroup.disable({ emitEvent: false });
			return;
		}
		this.formGroup.enable({ emitEvent: false });
		['Id', 'Status', 'IDOpportunity', 'IDQuotation', 'RefContractID', 'IsDisabled', 'IsDeleted', 'CreatedBy', 'CreatedDate', 'ModifiedBy', 'ModifiedDate'].forEach((key) => {
			this.formGroup.get(key)?.disable({ emitEvent: false });
		});
	}

	private get lifecycleVisibility() {
		return contractActionVisibility({
			hasId: !!this.item?.Id,
			status: this.contractStatus,
			canSubmit: !!this.pageConfig?.canSubmit,
			canApprove: !!this.pageConfig?.canApprove,
			canEdit: !!this.pageConfig?.canEdit,
		});
	}

	get showSubmitApproval(): boolean {
		return this.lifecycleVisibility.showSubmitApproval;
	}

	get showApproveContract(): boolean {
		return this.lifecycleVisibility.showApproveContract;
	}

	get showDisapproveContract(): boolean {
		return this.lifecycleVisibility.showDisapproveContract;
	}

	get showSignContract(): boolean {
		return this.lifecycleVisibility.showSignContract;
	}

	get showAmendment(): boolean {
		return this.lifecycleVisibility.showAmendment;
	}

	get showLiquidate(): boolean {
		return this.lifecycleVisibility.showLiquidate;
	}

	get showProcessDue(): boolean {
		return !!this.item?.Id && this.contractStatus === 'Signed' && !!this.pageConfig?.canEdit;
	}

	get showPrint(): boolean {
		return this.lifecycleVisibility.showPrint;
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
		const eventDate = this.formGroup?.getRawValue?.()?.EventDate ?? this.item?.EventDate;
		this.intelSteps = buildContractProgressSteps(this.contractStatus, eventDate);
		this.intelDocs = buildDocumentPack({
			contract: this.item,
			parent: this.parentContract,
			amendments: this.relatedAmendments,
		});
	}

	ionViewWillEnter(): void {
		this.actionBusy = false;
		const routeId = Number(this.route?.snapshot?.paramMap?.get('id') || 0);
		if (routeId > 0) this.reloadIfRouteChanged(routeId);
	}

	private reloadIfRouteChanged(routeId: number): void {
		const loadedId = Number(this.item?.Id || 0);
		this.id = routeId;
		if (loadedId > 0 && loadedId !== routeId) {
			this.item = null;
			this.clauseList = [];
			this.relatedAmendments = [];
			this.parentContract = null;
			this._loadRetried = false;
			this.preLoadData();
		}
	}

	preLoadData(event?: any): void {
		this._loadRetried = false;
		super.preLoadData(event);
		this.contractTemplateProvider
			.read({ Take: 200, Skip: 0, IsDisabled: 'skipped', SortBy: '[Name]' }, true)
			.then((res: any) => {
				this.templateList = res?.data || [];
				const wedding = this.templateList.find((t) => t.Code === 'CRM_WEDDING_STD');
				if (wedding) this.selectedTemplateId = wedding.Id;
				else if (this.templateList.length) this.selectedTemplateId = this.templateList[0].Id;
				this.cdr.markForCheck();
			})
			.catch(() => {});
	}

	loadedData(event?: any, ignoredFromGroup?: boolean): void {
		const wantedId = Number(this.id || 0);
		if (wantedId > 0 && this.item?.Id && Number(this.item.Id) !== wantedId) {
			this.item = null;
			this.pageConfig.showSpinner = true;
			this.loadAnItem(null);
			return;
		}
		if (wantedId > 0 && !this.item?.Id && !this._loadRetried) {
			this._loadRetried = true;
			this.item = null;
			this.pageConfig.showSpinner = true;
			setTimeout(() => this.loadAnItem(null), 600);
			return;
		}
		super.loadedData(event, ignoredFromGroup);
		const status = this.item?.Status || 'Draft';
		this.formGroup.get('Status')?.setValue(status, { emitEvent: false });
		this.applyFormLock();
		this.loadFailed = wantedId > 0 && !this.item?.Id;
		this.seedContactLookup();
		this.loadLinkageLabels().catch(() => {});
		if (!this.item?.Id) {
			this.clauseList = [];
			this.relatedAmendments = [];
			this.parentContract = null;
			this.refreshIntel();
			return;
		}
		this.refreshIntel();
		this.loadClauses().catch(() => {});
		setTimeout(() => this.loadDocumentRelations().catch(() => {}), 0);
	}

	private seedContactLookup(): void {
		const id = Number(this.formGroup?.getRawValue?.()?.IDContact || this.item?.IDContact || 0);
		if (id > 0) {
			const name = this.item?._Contact?.Name || this.item?.ContactName || '';
			this.applyContactOption(id, name || `#${id}`);
			this.contactProvider
				.getAnItem(id)
				.then((row: any) => {
					if (row?.Name && Number(this.formGroup?.getRawValue?.()?.IDContact || this.item?.IDContact) === id) {
						this.applyContactOption(id, row.Name);
					}
				})
				.catch(() => {});
		} else {
			this._ContactDataSource.selected = [];
			this._ContactDataSource.initSearch();
		}
	}

	private applyContactOption(id: number, name: string): void {
		this._ContactDataSource.selected = [{ Id: id, Name: name }];
		this._ContactDataSource.initSearch();
		this.cdr.markForCheck();
	}

	async loadLinkageLabels(): Promise<void> {
		const raw = this.formGroup?.getRawValue?.() || {};
		const oppId = Number(raw.IDOpportunity || this.item?.IDOpportunity || 0);
		const quoteId = Number(raw.IDQuotation || this.item?.IDQuotation || 0);
		this.opportunityLabel = '';
		this.quotationLabel = '';
		if (oppId > 0) {
			const row: any = await this.opportunityProvider.getAnItem(oppId).catch(() => null);
			this.opportunityLabel = row?.Name || row?.Code || `#${oppId}`;
		}
		if (quoteId > 0) {
			const row: any = await this.quotationProvider.getAnItem(quoteId).catch(() => null);
			this.quotationLabel = row?.Name || row?.Code || `#${quoteId}`;
		}
		this.cdr.markForCheck();
	}

	/** Re-read Status after GenCode put/get so the chip does not fall back to Draft. */
	async reenrichStatus(preferred?: string): Promise<void> {
		const id = Number(this.item?.Id || this.id || 0);
		if (preferred) {
			this.item = { ...(this.item || {}), Status: preferred };
			this.formGroup.get('Status')?.setValue(preferred, { emitEvent: false });
		}
		if (!id) {
			this.refreshIntel();
			return;
		}
		const row: any = await this.pageProvider.getAnItem(id).catch(() => null);
		if (row?.Id) {
			const status = row.Status || preferred || this.item?.Status || 'Draft';
			this.item = { ...this.item, ...row, Status: status };
			this.formGroup.get('Status')?.setValue(status, { emitEvent: false });
		}
		this.applyFormLock();
		this.refreshIntel();
		this.cdr.markForCheck();
	}

	async loadDocumentRelations(): Promise<void> {
		const id = Number(this.item?.Id || 0);
		if (!id || this._relationsLoading) return;
		this._relationsLoading = true;
		const refId = Number(this.item?.RefContractID || 0);
		try {
			const childrenPromise = this.pageProvider.read({ Take: 50, Skip: 0, RefContractID: id, ForceRefresh: true } as any, true).catch(() => ({ data: [] }));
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
		if (this.isLocked) {
			this.env.showMessage('Contract is locked after submit.', 'warning');
			return;
		}
		const prevStatus = this.contractStatus;
		let saved: any;
		try {
			saved = await super.saveChange2();
		} catch (err: any) {
			this.env.showMessage(this.saveErrorMessage(err), 'danger');
			return;
		}
		if (saved?.Id) {
			const status = resolveStatusAfterSave(saved.Status, prevStatus);
			this.item = { ...(this.item || {}), ...saved, Status: status };
			this.formGroup.get('Status')?.setValue(status, { emitEvent: false });
			this.formGroup.get('IDOpportunity')?.disable({ emitEvent: false });
			this.formGroup.get('IDQuotation')?.disable({ emitEvent: false });
			this.formGroup.get('RefContractID')?.disable({ emitEvent: false });
			this.formGroup.get('Status')?.disable({ emitEvent: false });
			if (!saved.Status) {
				await this.reenrichStatus(prevStatus);
				return;
			}
		} else {
			await this.reenrichStatus(prevStatus);
			return;
		}
		this.refreshIntel();
	}

	private saveErrorMessage(err: any): string {
		const body = err?.error || {};
		const inner = body?.InnerException?.ExceptionMessage || body?.InnerException?.Message || '';
		const candidates = [inner, body?.ExceptionMessage, body?.Message, err?.message];
		for (const candidate of candidates) {
			const text = String(candidate || '').trim();
			if (!text) continue;
			if (text === 'An error has occurred.') continue;
			if (text === 'Exception has been thrown by the target of an invocation.') continue;
			return text;
		}
		return 'Cannot save, please try again';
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
			Amount: null,
			OffsetDays: 0,
			TaskType: 'Milestone',
			Duration: null,
			DueDate: null,
			Sort: (this.clauseList?.length || 0) + 1,
		};
		this.patchClauseContentForm('');
	}

	startEditClause(row: any): void {
		if (!this.canEditClauses || !row) return;
		this.parentOptionList = this.buildParentOptions(row.Id);
		this.editingClause = { ...row, DueDate: clauseDateOnly(row.DueDate), TaskType: row.TaskType || (row.IsTask ? 'Milestone' : null) };
		this.patchClauseContentForm(row.ContentHtml);
	}

	onClauseTaskChange(isTask: boolean): void {
		if (!this.editingClause) return;
		if (isTask && !this.editingClause.TaskType) {
			this.editingClause.TaskType = 'Milestone';
		}
	}

	cancelEditClause(): void {
		this.editingClause = null;
		this.patchClauseContentForm('');
	}

	onClauseContentChange(value: string): void {
		if (this.editingClause) {
			this.editingClause.ContentHtml = value;
		}
	}

	patchClauseContentForm(html?: string): void {
		this.clauseContentForm.patchValue({ ContentHtml: html ?? '' }, { emitEvent: false });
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
				ContentHtml: this.clauseContentForm.get('ContentHtml')?.value ?? this.editingClause.ContentHtml,
				DueDate: clauseDateOnly(this.editingClause.DueDate),
				TaskType: this.editingClause.IsTask ? this.editingClause.TaskType || 'Milestone' : null,
				Id: this.editingClause.Id > 0 ? this.editingClause.Id : null,
			};
			const res: any = await this.contractClauseService.upsert(body);
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Saving completed!', 'success');
			this.editingClause = null;
			this.patchClauseContentForm('');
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

	private approvalPost(action: string): Promise<unknown> {
		return this.pageProvider.runContractAction(action, { Ids: [this.item.Id] });
	}

	async validatePayment(): Promise<boolean> {
		if (!this.item?.Id) return false;
		if (!this.paymentPercentOk) {
			this.env.showMessage('Payment plan must total 100%', 'warning');
			return false;
		}
		try {
			const res: any = await this.contractClauseService.validatePaymentPercent(this.item.Id);
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Payment plan must total 100%', 'warning');
				return false;
			}
			return true;
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || 'Payment plan must total 100%', 'warning');
			return false;
		}
	}

	async submitForApprovalContract(): Promise<void> {
		if (!this.showSubmitApproval || this.actionBusy) return;
		if (!(await this.validatePayment())) return;
		this.actionBusy = true;
		try {
			await this.approvalPost('SubmitForApproval');
			this.env.showMessage('Submit successfully!', 'success');
			await this.reenrichStatus('Submitted');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.actionBusy = false;
	}

	async approveContract(): Promise<void> {
		if (!this.showApproveContract || this.actionBusy) return;
		if (!(await this.validatePayment())) return;
		this.actionBusy = true;
		try {
			await this.approvalPost('Approve');
			this.env.showMessage('Approved successfully!', 'success');
			await this.reenrichStatus('Approved');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.actionBusy = false;
	}

	async disapproveContract(): Promise<void> {
		if (!this.showDisapproveContract || this.actionBusy) return;
		this.actionBusy = true;
		try {
			await this.approvalPost('Disapprove');
			this.env.showMessage('Disapprove successfully!', 'success');
			await this.reenrichStatus('Unapproved');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.actionBusy = false;
	}

	async signContract(): Promise<void> {
		if (!this.showSignContract || this.actionBusy) return;
		if (!(await this.validatePayment())) return;
		const force = this.contractStatus !== 'Approved';
		try {
			await this.env.showPrompt(force ? 'Sign contract now (force sign if not approved)?' : 'Sign this contract?', null, 'Sign contract', 'Sign', 'Cancel');
		} catch {
			return;
		}
		this.actionBusy = true;
		try {
			const res: any = await this.pageProvider.sign({ IDContract: this.item.Id, ForceSign: force });
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Signed!', 'success');
			await this.reenrichStatus('Signed');
			this.applyFormLock();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.actionBusy = false;
	}

	async printContract(): Promise<void> {
		if (!this.showPrint || this.actionBusy) return;
		this.actionBusy = true;
		try {
			const data: any = await this.pageProvider.print(this.item.Id);
			const clauses = Array.isArray(data?.Clauses) ? data.Clauses : [];
			if (!clauses.length) {
				this.env.showMessage('Add at least one clause before printing.', 'warning');
				return;
			}
			const w = window.open('', '_blank');
			if (!w) {
				this.env.showMessage('Cannot open print window', 'warning');
				return;
			}
			const esc = (v: any) =>
				String(v ?? '')
					.replace(/&/g, '&amp;')
					.replace(/</g, '&lt;')
					.replace(/>/g, '&gt;')
					.replace(/"/g, '&quot;');
			const clauseBlocks = clauses
				.map((c: any) => {
					const meta: string[] = [];
					if (c.IsPaymentTerm) meta.push(`${esc(c.Percent || 0)}% · ${esc(c.TriggerType || '')}`);
					if (c.IsTask) meta.push('Task');
					const body = c.ContentHtml ? String(c.ContentHtml) : `<p><em>${esc('No content')}</em></p>`;
					return `<section class="clause">
						<h2>${esc(c.ClauseNo ? c.ClauseNo + '. ' : '')}${esc(c.Name || '')}</h2>
						${meta.length ? `<p class="meta">${meta.join(' · ')}</p>` : ''}
						<div class="ql-body">${body}</div>
					</section>`;
				})
				.join('');
			w.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>${esc(data?.Code || data?.Name || 'Contract')}</title>
<style>
body{font-family:Georgia,serif;padding:28px;color:#111;line-height:1.45;max-width:900px;margin:0 auto}
h1{font-size:1.6rem;margin:0 0 8px}
.header{border-bottom:2px solid #222;padding-bottom:12px;margin-bottom:20px}
.meta{color:#555;font-size:.9rem;margin:4px 0}
.clause{margin:18px 0;page-break-inside:avoid}
.clause h2{font-size:1.1rem;margin:0 0 6px}
.ql-body p{margin:0 0 8px}
table{width:100%;border-collapse:collapse;margin-top:8px}
td,th{border:1px solid #ccc;padding:6px;text-align:left;font-size:.9rem}
@media print{body{padding:12px}}
</style></head><body>
<div class="header">
<h1>${esc(data?.Name || '')}</h1>
<p class="meta">${esc(data?.Code || '')} · ${esc(data?.Status || '')} · ${esc(data?.ContactName || '')}</p>
<p class="meta">${esc('Guests')}: ${esc(data?.NumberOfGuests || 0)} · ${esc('Amount')}: ${esc(data?.Amount || 0)}</p>
${data?.Remark ? `<p class="meta">${esc(data.Remark)}</p>` : ''}
</div>
${clauseBlocks}
<script>window.onload=function(){window.print()}</script>
</body></html>`);
			w.document.close();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		} finally {
			this.actionBusy = false;
			this.cdr.markForCheck();
		}
	}

	async createAmendment(): Promise<void> {
		if (!this.showAmendment || this.actionBusy) return;
		try {
			await this.env.showPrompt('Create amendment from this signed contract?', null, 'Amendment', 'Create', 'Cancel');
		} catch {
			return;
		}
		this.actionBusy = true;
		try {
			const res: any = await this.pageProvider.amendment({ IDContract: this.item.Id });
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			const newId = res?.CreatedIds?.[0];
			this.env.showMessage('Amendment created', 'success');
			if (newId) {
				this.nav('/crm-contract/' + newId, 'forward');
			} else {
				await this.loadDocumentRelations();
			}
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.actionBusy = false;
	}

	async liquidateContract(): Promise<void> {
		if (!this.showLiquidate || this.actionBusy) return;
		try {
			await this.env.showPrompt('Liquidate this signed contract?', null, 'Liquidate', 'Liquidate', 'Cancel');
		} catch {
			return;
		}
		this.actionBusy = true;
		try {
			const res: any = await this.pageProvider.liquidate({ IDContract: this.item.Id });
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Liquidated', 'success');
			await this.reenrichStatus('Liquidated');
			this.applyFormLock();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.actionBusy = false;
	}

	async processPaymentDue(triggerType: string): Promise<void> {
		if (!this.showProcessDue || this.actionBusy) return;
		this.actionBusy = true;
		try {
			const res: any = await this.contractClauseService.processPaymentDue(this.item.Id, triggerType);
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Saving completed!', 'success');
			await this.loadClauses();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.actionBusy = false;
	}
}
