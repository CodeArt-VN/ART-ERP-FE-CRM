import { ChangeDetectorRef, Component, Input, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { AlertController, LoadingController, ModalController, NavController } from '@ionic/angular';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { ApiSetting } from 'src/app/services/static/api-setting';
import { CRM_ContractProvider, LIST_ContractTemplateProvider } from 'src/app/services/static/services.service';
import { ContractClauseService } from 'src/app/services/crm/contract-clause.service';
import { mergeDateWithOriginalTime, toDateInputValue } from '../pipeline-view.util';
import { clauseDepthMap } from '../opportunity-flow.util';
import { CONTRACT_TRIGGER_TYPES, isPaymentPercentComplete, paymentPercentSum } from './contract-clause.util';

@Component({
	selector: 'app-crm-contract-modal',
	templateUrl: './crm-contract-modal.page.html',
	standalone: false,
	providers: [ContractClauseService],
})
export class CrmContractModalPage extends PageBase {
	@Input() item: any;
	@Input() quotations: any[] = [];
	@Input() canEdit = false;
	@Input() canDelete = false;
	@Input() canSubmit = false;
	@Input() canApprove = false;
	busy = false;
	clauseBusy = false;
	private originalDates: Record<string, any> = {};

	templateList: any[] = [];
	selectedTemplateId: number = null;
	clauseList: any[] = [];
	editingClause: any = null;
	triggerTypes = CONTRACT_TRIGGER_TYPES;

	public contractClauseService = inject(ContractClauseService);

	constructor(
		public pageProvider: CRM_ContractProvider,
		public contractTemplateProvider: LIST_ContractTemplateProvider,
		public env: EnvService,
		public navCtrl: NavController,
		public modalController: ModalController,
		public alertCtrl: AlertController,
		public formBuilder: FormBuilder,
		public cdr: ChangeDetectorRef,
		public loadingController: LoadingController
	) {
		super();
		this.pageConfig.isDetailPage = true;
		this.formGroup = formBuilder.group({
			Code: [''],
			Name: ['', Validators.required],
			IDQuotation: [null],
			ContractDate: [''],
			EventDate: [''],
			EndDate: [''],
			NumberOfGuests: [0],
			Amount: [0],
			Remark: [''],
		});
	}

	get contractId(): number {
		const id = Number(this.item?.Id || 0);
		return Number.isFinite(id) && id > 0 ? id : 0;
	}

	get contractStatus(): string {
		return String(this.item?.Status || 'Draft');
	}

	get isLocked(): boolean {
		return ['Signed', 'Canceled', 'Cancelled', 'Liquidated'].includes(this.contractStatus);
	}

	get canEditHeader(): boolean {
		return this.canEdit && !this.isLocked;
	}

	get canEditClauses(): boolean {
		return this.canEditHeader && ['Draft', 'Unapproved', 'New'].includes(this.contractStatus);
	}

	get clauseDepth(): Map<number, number> {
		return clauseDepthMap(this.clauseList);
	}

	parentOptions(excludeId?: number): any[] {
		return (this.clauseList || []).filter((c) => c?.Id && c.Id !== excludeId);
	}

	depthOf(row: any): number {
		return this.clauseDepth.get(row?.Id) || 0;
	}

	get paymentPercentTotal(): number {
		return paymentPercentSum(this.clauseList);
	}

	get paymentPercentOk(): boolean {
		return isPaymentPercentComplete(this.clauseList);
	}

	get showSubmitApproval(): boolean {
		return this.contractId > 0 && ['Draft', 'Unapproved'].includes(this.contractStatus) && (this.canSubmit || this.pageConfig?.canSubmit);
	}

	get showApproveContract(): boolean {
		return this.contractId > 0 && this.contractStatus === 'Submitted' && (this.canApprove || this.pageConfig?.canApprove);
	}

	get showDisapproveContract(): boolean {
		return this.contractId > 0 && ['Submitted', 'Approved'].includes(this.contractStatus) && (this.canApprove || this.pageConfig?.canApprove);
	}

	get showAmendment(): boolean {
		return this.contractId > 0 && this.contractStatus === 'Signed' && this.canEdit;
	}

	get showLiquidate(): boolean {
		return this.contractId > 0 && this.contractStatus === 'Signed' && this.canEdit;
	}

	get showSignContract(): boolean {
		return this.contractId > 0 && this.canEdit && ['Draft', 'Approved', 'Unapproved', 'Submitted'].includes(this.contractStatus);
	}

	get showProcessDue(): boolean {
		return this.contractId > 0 && this.contractStatus === 'Signed' && this.canEdit;
	}

	ngOnInit() {
		this.pageConfig.canEdit = this.canEdit;
		this.pageConfig.canDelete = this.canDelete;
		this.pageConfig.canSubmit = this.canSubmit || this.pageConfig.canSubmit;
		this.pageConfig.canApprove = this.canApprove || this.pageConfig.canApprove;
		const src = this.item || {};
		this.originalDates = {
			ContractDate: src.ContractDate || null,
			EventDate: src.EventDate || null,
			EndDate: src.EndDate || null,
		};
		this.formGroup.patchValue({
			Code: src.Code || '',
			Name: src.Name || '',
			IDQuotation: src.IDQuotation || null,
			ContractDate: toDateInputValue(src.ContractDate),
			EventDate: toDateInputValue(src.EventDate),
			EndDate: toDateInputValue(src.EndDate),
			NumberOfGuests: src.NumberOfGuests ?? 0,
			Amount: src.Amount ?? 0,
			Remark: src.Remark || '',
		});
		if (!this.canEditHeader) {
			this.formGroup.disable({ emitEvent: false });
		}
		this.formGroup.markAsPristine();
		this.pageConfig.showSpinner = false;
		this.loadTemplates();
		if (this.contractId) this.loadClauses();
	}

	async loadTemplates() {
		try {
			const res: any = await Promise.resolve(this.contractTemplateProvider.read({ Take: 200 })).catch(() => ({ data: [] }));
			this.templateList = res?.data || res || [];
			const wedding = this.templateList.find((t) => t.Code === 'CRM_WEDDING_STD');
			if (wedding) this.selectedTemplateId = wedding.Id;
			else if (this.templateList.length) this.selectedTemplateId = this.templateList[0].Id;
			this.cdr.detectChanges();
		} catch (err) {
			console.error(err);
		}
	}

	async loadClauses() {
		if (!this.contractId) {
			this.clauseList = [];
			return;
		}
		try {
			this.clauseList = await this.contractClauseService.listByContract(this.contractId);
			this.cdr.detectChanges();
		} catch (err: any) {
			console.error(err);
			this.env.showMessage(err?.error?.Message || err?.message || 'Cannot get data', 'danger');
		}
	}

	private approvalPost(path: string): Promise<unknown> {
		return this.pageProvider.commonService.connect('POST', ApiSetting.apiDomain(path), { Ids: [this.contractId] }).toPromise();
	}

	/** Local save (not PageBase.saveChange) — keep header open after save by default. */
	async saveContractHeader(stayOpen = true) {
		if (!this.canEditHeader || this.formGroup.invalid || this.busy) return;
		this.busy = true;
		const v = this.formGroup.getRawValue();
		const body: any = {
			Id: this.contractId || 0,
			IDOpportunity: this.item?.IDOpportunity || null,
			IDContact: this.item?.IDContact || null,
			IDBranch: this.item?.IDBranch || this.env.selectedBranch,
			IDQuotation: v.IDQuotation || null,
			Code: (v.Code || '').trim() || null,
			Name: (v.Name || '').trim(),
			ContractDate: mergeDateWithOriginalTime(v.ContractDate, this.originalDates['ContractDate']),
			EventDate: mergeDateWithOriginalTime(v.EventDate, this.originalDates['EventDate']),
			EndDate: mergeDateWithOriginalTime(v.EndDate, this.originalDates['EndDate']),
			NumberOfGuests: Math.max(0, Math.round(Number(v.NumberOfGuests || 0))),
			Amount: Number(v.Amount || 0),
			Remark: (v.Remark || '').trim() || null,
			Status: this.item?.Status || 'Draft',
		};
		try {
			const saved: any = await this.pageProvider.save(body);
			this.item = { ...this.item, ...saved };
			this.formGroup.patchValue({
				Code: saved.Code || body.Code,
				Name: saved.Name || body.Name,
			});
			this.formGroup.markAsPristine();
			this.env.showMessage('Saving completed!', 'success');
			if (!stayOpen) {
				await this.modalController.dismiss(saved, 'saved');
			} else {
				await this.loadClauses();
			}
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.busy = false;
	}

	async delete() {
		if (!this.contractId || !this.canDelete || this.busy) return;
		try {
			await this.env.showPrompt('Do you want to delete?', this.item.Name || this.item.Code, 'Delete');
		} catch {
			return;
		}
		this.busy = true;
		try {
			await this.pageProvider.delete(this.item);
			this.env.showMessage('DELETE_RESULT_SUCCESS', 'success');
			await this.modalController.dismiss(null, 'saved');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.busy = false;
	}

	async applyTemplate() {
		if (!this.selectedTemplateId) {
			this.env.showMessage('Please select a template', 'warning');
			return;
		}
		if (!this.contractId) {
			await this.saveContractHeader(true);
		}
		if (!this.contractId) return;

		if (this.clauseList.length) {
			try {
				await this.env.showPrompt('Replace existing clauses with template?', null, 'Apply template', 'Apply', 'Cancel');
			} catch {
				return;
			}
		}

		this.clauseBusy = true;
		try {
			const res: any = await this.contractClauseService.copyFromTemplate(this.contractId, this.selectedTemplateId, true);
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Saving completed!', 'success');
			await this.loadClauses();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.clauseBusy = false;
	}

	startAddClause() {
		if (!this.canEditClauses) return;
		this.editingClause = {
			Id: 0,
			IDContract: this.contractId,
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
			Sort: (this.clauseList.length + 1) * 10,
		};
	}

	startEditClause(row: any) {
		if (!this.canEditClauses) return;
		this.editingClause = { ...row };
	}

	cancelEditClause() {
		this.editingClause = null;
	}

	async saveClauseRow() {
		if (!this.editingClause?.Name?.trim()) {
			this.env.showMessage('Please enter name', 'warning');
			return;
		}
		if (!this.contractId) await this.saveContractHeader(true);
		if (!this.contractId) return;

		this.clauseBusy = true;
		try {
			const body = {
				...this.editingClause,
				IDContract: this.contractId,
				Percent: this.editingClause.IsPaymentTerm ? this.editingClause.Percent : null,
			};
			const res: any = await this.contractClauseService.upsert(body);
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.editingClause = null;
			this.env.showMessage('Saving completed!', 'success');
			await this.loadClauses();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.clauseBusy = false;
	}

	async deleteClause(row: any) {
		if (!this.canEditClauses || !row?.Id) return;
		try {
			await this.env.showPrompt('Are you sure you want to delete this line?', null, 'Delete', 'Delete', 'Cancel');
		} catch {
			return;
		}
		this.clauseBusy = true;
		try {
			await this.contractClauseService.delete(row.Id);
			this.env.showMessage('Deleted!', 'success');
			await this.loadClauses();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.clauseBusy = false;
	}

	async validatePayment(): Promise<boolean> {
		if (!this.contractId) return false;
		if (!this.paymentPercentOk) {
			this.env.showMessage('Payment terms must total 100%', 'warning');
			return false;
		}
		try {
			const res: any = await this.contractClauseService.validatePaymentPercent(this.contractId);
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Payment terms must total 100%', 'warning');
				return false;
			}
			return true;
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || 'Payment terms must total 100%', 'warning');
			return false;
		}
	}

	async submitForApprovalContract() {
		if (!this.showSubmitApproval || this.busy) return;
		if (!(await this.validatePayment())) return;
		this.busy = true;
		try {
			await this.approvalPost('CRM/Contract/SubmitForApproval');
			this.env.showMessage('Submit successfully!', 'success');
			await this.modalController.dismiss({ Id: this.contractId, Status: 'Submitted' }, 'saved');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.busy = false;
	}

	async approveContract() {
		if (!this.showApproveContract || this.busy) return;
		if (!(await this.validatePayment())) return;
		this.busy = true;
		try {
			await this.approvalPost('CRM/Contract/Approve');
			this.env.showMessage('Approved successfully!', 'success');
			await this.modalController.dismiss({ Id: this.contractId, Status: 'Approved' }, 'saved');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.busy = false;
	}

	async disapproveContract() {
		if (!this.showDisapproveContract || this.busy) return;
		this.busy = true;
		try {
			await this.approvalPost('CRM/Contract/Disapprove');
			this.env.showMessage('Disapprove successfully!', 'success');
			await this.modalController.dismiss({ Id: this.contractId, Status: 'Unapproved' }, 'saved');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.busy = false;
	}

	async signContract() {
		if (!this.showSignContract || this.busy) return;
		if (!this.contractId) await this.saveContractHeader(true);
		if (!(await this.validatePayment())) return;
		const force = this.contractStatus !== 'Approved';
		try {
			await this.env.showPrompt(
				force ? 'Sign contract now (force sign if not approved)?' : 'Sign this contract?',
				null,
				'Sign contract',
				'Sign',
				'Cancel'
			);
		} catch {
			return;
		}
		this.busy = true;
		try {
			const res: any = await this.pageProvider.commonService
				.connect('POST', ApiSetting.apiDomain('CRM/Contract/Sign'), { IDContract: this.contractId, ForceSign: force })
				.toPromise();
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Signed!', 'success');
			await this.modalController.dismiss({ Id: this.contractId, Status: 'Signed' }, 'saved');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.busy = false;
	}

	async processPaymentDue(triggerType: string) {
		if (!this.showProcessDue || this.busy) return;
		this.busy = true;
		try {
			const res: any = await this.contractClauseService.processPaymentDue(this.contractId, triggerType);
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Saving completed!', 'success');
			await this.loadClauses();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.busy = false;
	}

	async openPmTask(row: any, ev?: Event) {
		ev?.stopPropagation?.();
		const id = Number(row?.IDPMTask || 0);
		if (!(id > 0)) return;
		await this.modalController.dismiss({ Id: this.contractId, openPmTaskId: id }, 'navigate');
		this.nav('task/' + id + '/0/list', 'forward');
	}

	async printContract() {
		if (!this.contractId || this.busy) return;
		this.busy = true;
		try {
			const data: any = await this.pageProvider.commonService
				.connect('GET', ApiSetting.apiDomain('CRM/Contract/Print/' + this.contractId), null)
				.toPromise();
			const w = window.open('', '_blank');
			if (!w) {
				this.env.showMessage('Cannot open print window', 'warning');
				return;
			}
			const clauses = (data?.Clauses || [])
				.map(
					(c: any) =>
						`<tr><td>${c.ClauseNo || ''}</td><td>${c.Name || ''}</td><td>${c.IsPaymentTerm ? (c.Percent || 0) + '%' : ''}</td><td>${c.TriggerType || ''}</td></tr>`
				)
				.join('');
			w.document.write(`<!doctype html><html><head><title>${data?.Code || data?.Name || 'Contract'}</title>
<style>body{font-family:sans-serif;padding:24px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px;text-align:left}</style>
</head><body>
<h1>${data?.Name || ''}</h1>
<p>${data?.Code || ''} · ${data?.Status || ''} · ${data?.ContactName || ''}</p>
<p>Guests: ${data?.NumberOfGuests || 0} · Amount: ${data?.Amount || 0}</p>
<table><thead><tr><th>No</th><th>Clause</th><th>%</th><th>Trigger</th></tr></thead><tbody>${clauses}</tbody></table>
<script>window.onload=function(){window.print()}</script>
</body></html>`);
			w.document.close();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.busy = false;
	}

	async createAmendment() {
		if (!this.showAmendment || this.busy) return;
		try {
			await this.env.showPrompt('Create amendment from this signed contract?', null, 'Amendment', 'Create', 'Cancel');
		} catch {
			return;
		}
		this.busy = true;
		try {
			const res: any = await this.pageProvider.commonService
				.connect('POST', ApiSetting.apiDomain('CRM/Contract/Amendment'), { IDContract: this.contractId })
				.toPromise();
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			const newId = res?.CreatedIds?.[0];
			this.env.showMessage('Amendment created', 'success');
			await this.modalController.dismiss({ Id: newId || this.contractId, Status: 'Draft' }, 'saved');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.busy = false;
	}

	async liquidateContract() {
		if (!this.showLiquidate || this.busy) return;
		try {
			await this.env.showPrompt('Liquidate this signed contract?', null, 'Liquidate', 'Liquidate', 'Cancel');
		} catch {
			return;
		}
		this.busy = true;
		try {
			const res: any = await this.pageProvider.commonService
				.connect('POST', ApiSetting.apiDomain('CRM/Contract/Liquidate'), { IDContract: this.contractId })
				.toPromise();
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Liquidated', 'success');
			await this.modalController.dismiss({ Id: this.contractId, Status: 'Liquidated' }, 'saved');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.busy = false;
	}
}
