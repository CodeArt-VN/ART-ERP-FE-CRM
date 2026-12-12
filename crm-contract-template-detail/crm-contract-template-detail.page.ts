import { Component, ChangeDetectorRef, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, FormControl, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AlertController, LoadingController, NavController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { ContractTemplateClauseService } from 'src/app/services/crm/contract-template-clause.service';
import { LIST_ContractTemplateProvider } from 'src/app/services/static/services.service';
import { clauseDepthMap } from '../deal-detail/deal-flow.util';
import { CONTRACT_TRIGGER_TYPES } from '../deal-detail/modals/contract-clause.util';
import { CRM_CONTRACT_TEMPLATE_TOKENS, defaultTemplateSegment, filterClauses, publicTemplateRemark } from './crm-contract-template-detail.util';

@Component({
	selector: 'app-crm-contract-template-detail',
	templateUrl: './crm-contract-template-detail.page.html',
	styleUrls: ['./crm-contract-template-detail.page.scss'],
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	providers: [ContractTemplateClauseService],
})
export class CrmContractTemplateDetailPage extends PageBase {
	/** s1 Document · s2 Clauses · s3 Settings (author-first CLM). */
	segmentView = 's1';
	clauseList: any[] = [];
	editingClause: any = null;
	clauseBusy = false;
	clauseKeyword = '';
	triggerTypes = CONTRACT_TRIGGER_TYPES;
	showEditorContent = true;
	templateBeforeChange = '';
	contentTokenList = CRM_CONTRACT_TEMPLATE_TOKENS;
	clauseContentForm;

	public templateClauseService = inject(ContractTemplateClauseService);

	constructor(
		public pageProvider: LIST_ContractTemplateProvider,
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

		this.clauseContentForm = formBuilder.group({
			ContentHtml: [''],
		});

		this.formGroup = formBuilder.group({
			Id: new FormControl({ value: '', disabled: true }),
			Code: [''],
			Name: ['', Validators.required],
			Remark: [''],
			ContentOfContract: [''],
			Sort: [''],
			IsDisabled: new FormControl({ value: '', disabled: true }),
			IsDeleted: new FormControl({ value: '', disabled: true }),
			CreatedBy: new FormControl({ value: '', disabled: true }),
			CreatedDate: new FormControl({ value: '', disabled: true }),
			ModifiedBy: new FormControl({ value: '', disabled: true }),
			ModifiedDate: new FormControl({ value: '', disabled: true }),
		});
	}

	get canEditClauses(): boolean {
		return !!this.pageConfig?.canEdit && !!this.item?.Id;
	}

	/** Page title remark — never show internal seed text like "Wave C seed". */
	get titleRemark(): string {
		return publicTemplateRemark(this.formGroup?.value?.Remark, this.pageConfig?.pageRemark);
	}

	get clauseDepth(): Map<number, number> {
		return clauseDepthMap(this.clauseList);
	}

	get filteredClauses(): any[] {
		return filterClauses(this.clauseList, this.clauseKeyword);
	}

	get contentDirty(): boolean {
		return !!this.formGroup?.get('ContentOfContract')?.dirty;
	}

	depthOf(row: any): number {
		return this.clauseDepth.get(row?.Id) || 0;
	}

	parentOptions(excludeId?: number): any[] {
		return (this.clauseList || []).filter((c) => c?.Id && c.Id !== excludeId);
	}

	isClauseSelected(row: any): boolean {
		return !!this.editingClause && this.editingClause.Id === row?.Id;
	}

	segmentChanged(ev: any) {
		this.segmentView = ev.detail.value;
	}

	loadedData(event?: any, ignoredFromGroup?: boolean): void {
		super.loadedData(event, ignoredFromGroup);
		if (this.item) {
			this.templateBeforeChange = this.item.ContentOfContract;
		}
		this.scrubSeedRemark();
		if (!this.item?.Id) {
			this.clauseList = [];
			this.editingClause = null;
			this.segmentView = defaultTemplateSegment(false);
		} else {
			this.segmentView = defaultTemplateSegment(true);
			this.loadClauses().catch(() => {});
		}
	}

	/** Persist-clear internal seed remarks so clients never see "Wave C seed". */
	private scrubSeedRemark(): void {
		const ctrl = this.formGroup?.get('Remark');
		const raw = String(ctrl?.value || '').trim();
		if (!raw) return;
		if (publicTemplateRemark(raw, '') !== '') return;
		ctrl.setValue('');
		ctrl.markAsDirty();
		if (this.item) this.item.Remark = '';
		this.saveChange().catch(() => {});
	}

	onTemplateChange(value: string) {
		this.formGroup.get('ContentOfContract')?.setValue(value);
		this.formGroup.get('ContentOfContract')?.markAsDirty();
	}

	edit() {
		this.showEditorContent = true;
		this.templateBeforeChange = this.item?.ContentOfContract;
	}

	preView() {
		this.showEditorContent = false;
		this.templateBeforeChange = this.item?.ContentOfContract;
		const html = this.formGroup.get('ContentOfContract')?.value ?? '';
		if (this.item) {
			this.item.ContentOfContract = html;
		}
	}

	setEditorMode(mode: string | number) {
		if (String(mode) === 'edit') this.edit();
		else this.preView();
	}

	onClauseContentChange(value: string) {
		if (this.editingClause) {
			this.editingClause.ContentHtml = value;
		}
	}

	patchClauseContentForm(html?: string) {
		this.clauseContentForm.patchValue({ ContentHtml: html ?? '' }, { emitEvent: false });
	}

	async saveChange() {
		await super.saveChange2();
	}

	async loadClauses(): Promise<void> {
		const id = Number(this.item?.Id || 0);
		if (!id) {
			this.clauseList = [];
			return;
		}
		try {
			this.clauseList = await this.templateClauseService.listByTemplate(id);
			this.cdr.detectChanges();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || 'Cannot get data', 'danger');
		}
	}

	addClause(): void {
		if (!this.canEditClauses) return;
		this.editingClause = {
			Id: 0,
			IDContractTemplate: this.item.Id,
			IDParent: null,
			Name: '',
			ClauseNo: '',
			ContentHtml: '',
			IsTask: false,
			IsPaymentTerm: false,
			TriggerType: 'OnSign',
			Percent: null,
			OffsetDays: 0,
			Sort: (this.clauseList?.length || 0) + 1,
		};
		this.patchClauseContentForm('');
	}

	startEditClause(row: any): void {
		if (!this.canEditClauses || !row) return;
		this.editingClause = { ...row };
		this.patchClauseContentForm(row.ContentHtml);
	}

	cancelEditClause(): void {
		this.editingClause = null;
		this.patchClauseContentForm('');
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
				IDContractTemplate: this.item.Id,
				Name: name,
				ContentHtml: this.clauseContentForm.get('ContentHtml')?.value ?? this.editingClause.ContentHtml,
				Id: this.editingClause.Id > 0 ? this.editingClause.Id : null,
			};
			const res: any = await this.templateClauseService.upsert(body);
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Saving completed!', 'success');
			this.editingClause = null;
			await this.loadClauses();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.clauseBusy = false;
	}

	/** Alias for toolbar/reload UX in template. */
	saveClauses(): Promise<void> {
		return this.loadClauses();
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
			await this.templateClauseService.delete(row.Id);
			this.env.showMessage('DELETE_RESULT_SUCCESS', 'success');
			if (this.editingClause?.Id === row.Id) {
				this.cancelEditClause();
			}
			await this.loadClauses();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.clauseBusy = false;
	}
}
