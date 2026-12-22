import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { AlertController, LoadingController, ModalController, NavController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { ContractTemplateClauseService } from 'src/app/services/crm/contract-template-clause.service';
import { LIST_ContractTemplateProvider, SYS_TypeProvider } from 'src/app/services/static/services.service';
import { ContractEditorVariable } from 'src/app/components/contract-editor/contract-editor.util';
import { CONTRACT_TRIGGER_TYPES, clauseDateOnly, clauseNumberOrNull } from '../../deal-detail/modals/contract-clause.util';
import { executionTypeOptions, isMilestoneTask, isOrderLevelTask, taskTypeFromMilestone } from '../../crm-execution-type.util';

@Component({
	selector: 'app-template-clause-compose-modal',
	templateUrl: './template-clause-compose-modal.page.html',
	styleUrls: ['./template-clause-compose-modal.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
	providers: [ContractTemplateClauseService],
})
export class TemplateClauseComposeModalPage extends PageBase {
	@Input() item: any;
	@Input() canEdit = true;
	@Input() selectedClause: any;
	@Input() variables: ContractEditorVariable[] = [];

	clauseList: any[] = [];
	editingClause: any = null;
	clauseBusy = false;
	clauseForm;
	triggerTypes = CONTRACT_TRIGGER_TYPES.map((row) => ({ ...row }));
	typeRows: any[] = [];
	executionTypes: any[] = [];

	constructor(
		public pageProvider: LIST_ContractTemplateProvider,
		public clauseService: ContractTemplateClauseService,
		public typeProvider: SYS_TypeProvider,
		public env: EnvService,
		public navCtrl: NavController,
		public route: ActivatedRoute,
		public modalController: ModalController,
		public alertCtrl: AlertController,
		public formBuilder: FormBuilder,
		public cdr: ChangeDetectorRef,
		public loadingController: LoadingController,
		public translate: TranslateService
	) {
		super();
		this.pageConfig.isDetailPage = true;
		this.triggerTypes = CONTRACT_TRIGGER_TYPES.map((row) => ({ ...row, Name: this.translate.instant(row.Name) }));
		this.clauseForm = formBuilder.group({
			Code: [''],
			Name: ['', Validators.required],
			IsPaymentTerm: [false],
			TriggerType: ['OnSign'],
			Percent: [null],
			Amount: [null],
			OffsetDays: [0],
			IsTask: [false],
			IDExecutionType: [null],
			IsMilestone: [true],
			Duration: [null],
			DueDate: [null],
		});
	}

	get executionTypeLabel(): string {
		return isOrderLevelTask(this.typeRows, this.clauseList, this.editingClause?.IDParent)
			? 'Order type'
			: 'Work classification';
	}

	get showDueDate(): boolean {
		const isTask = !!this.clauseForm.get('IsTask')?.value;
		const isPayment = !!this.clauseForm.get('IsPaymentTerm')?.value;
		const trigger = this.clauseForm.get('TriggerType')?.value;
		return isTask || (isPayment && trigger === 'DueDate');
	}

	async ngOnInit() {
		this.pageConfig.showSpinner = false;
		this.clauseForm.get('IsTask')?.valueChanges.subscribe(() => this.syncExecutionTypeRequired());
		await this.loadTypes();
		this.loadClauses()
			.then(() => {
				if (this.selectedClause) {
					const row = this.clauseList.find((item) => item.Id === this.selectedClause.Id) || this.selectedClause;
					this.startEditClause(row);
					return;
				}
				if (this.canEdit && this.item?.Id) this.addClause();
			})
			.catch(() => {});
	}

	onClauseContentChange(value: string) {
		if (this.editingClause) this.editingClause.ContentHtml = value;
	}

	async loadClauses() {
		const id = Number(this.item?.Id || 0);
		if (!id) {
			this.clauseList = [];
			return;
		}
		this.clauseList = await this.clauseService.listByTemplate(id);
		this.cdr.detectChanges();
	}

	addClause() {
		if (!this.canEdit || !this.item?.Id) return;
		this.editingClause = {
			Id: 0,
			IDContractTemplate: this.item.Id,
			IDParent: null,
			Code: '',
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
		this.clauseForm.patchValue(
			{
				Code: '',
				Name: '',
				IsPaymentTerm: false,
				TriggerType: 'OnSign',
				Percent: null,
				Amount: null,
				OffsetDays: 0,
				IsTask: false,
				IDExecutionType: null,
				IsMilestone: true,
				Duration: null,
				DueDate: null,
			},
			{ emitEvent: false }
		);
		this.refreshExecutionTypes();
		this.syncExecutionTypeRequired();
		this.focusClauseCode();
	}

	startEditClause(row: any) {
		if (!row) return;
		this.editingClause = { ...row };
		this.clauseForm.patchValue(
			{
				Code: row.Code || '',
				Name: row.Name || '',
				IsPaymentTerm: !!row.IsPaymentTerm,
				TriggerType: row.TriggerType || 'OnSign',
				Percent: row.Percent ?? null,
				Amount: row.Amount ?? null,
				OffsetDays: row.OffsetDays || 0,
				IsTask: !!row.IsTask,
				IDExecutionType: row.IDExecutionType || null,
				IsMilestone: isMilestoneTask(row.TaskType),
				Duration: row.Duration ?? null,
				DueDate: clauseDateOnly(row.DueDate),
			},
			{ emitEvent: false }
		);
		this.refreshExecutionTypes();
		this.syncExecutionTypeRequired();
	}

	async saveChange() {
		this.syncExecutionTypeRequired();
		if (this.clauseForm.invalid) {
			this.clauseForm.markAllAsTouched();
			Object.keys(this.clauseForm.controls).forEach((key) => this.clauseForm.get(key)?.markAsDirty());
			return;
		}
		const name = String(this.clauseForm.get('Name')?.value || '').trim();
		if (name) {
			const saved = await this.persistClause();
			if (!saved) return;
		}
		await this.closeModal();
	}

	private async persistClause(): Promise<boolean> {
		if (!this.item?.Id) {
			this.env.showMessage('Save the contract template first, then add clauses', 'warning');
			return false;
		}
		if (!this.editingClause || this.clauseBusy) return false;
		const name = String(this.clauseForm.get('Name')?.value || this.editingClause.Name || '').trim();
		const code = String(this.clauseForm.get('Code')?.value || '').trim();
		if (!name) {
			this.clauseForm.get('Name')?.setErrors({ required: true });
			this.clauseForm.get('Name')?.markAsDirty();
			return false;
		}
		const isTask = !!this.clauseForm.get('IsTask')?.value;
		const executionType = isTask ? Number(this.clauseForm.get('IDExecutionType')?.value) || null : null;
		if (isTask && !executionType) {
			this.syncExecutionTypeRequired();
			this.clauseForm.get('IDExecutionType')?.markAsDirty();
			return false;
		}
		this.clauseBusy = true;
		try {
			const isPaymentTerm = !!this.clauseForm.get('IsPaymentTerm')?.value;
			const body = {
				...this.editingClause,
				IDContractTemplate: this.item.Id,
				Code: code,
				Name: name,
				ContentHtml: this.editingClause.ContentHtml,
				IsPaymentTerm: isPaymentTerm,
				IsTask: isTask,
				TriggerType: isPaymentTerm ? this.clauseForm.get('TriggerType')?.value || 'OnSign' : this.editingClause.TriggerType || 'OnSign',
				Percent: isPaymentTerm ? clauseNumberOrNull(this.clauseForm.get('Percent')?.value) : this.editingClause.Percent ?? null,
				Amount: isPaymentTerm ? clauseNumberOrNull(this.clauseForm.get('Amount')?.value) : this.editingClause.Amount ?? null,
				OffsetDays: isPaymentTerm ? Number(this.clauseForm.get('OffsetDays')?.value) || 0 : this.editingClause.OffsetDays || 0,
				TaskType: isTask ? taskTypeFromMilestone(!!this.clauseForm.get('IsMilestone')?.value) : null,
				Duration: isTask ? clauseNumberOrNull(this.clauseForm.get('Duration')?.value) : null,
				IDExecutionType: executionType,
				DueDate: this.showDueDate ? clauseDateOnly(this.clauseForm.get('DueDate')?.value) : clauseDateOnly(this.editingClause.DueDate),
				Id: this.editingClause.Id > 0 ? this.editingClause.Id : null,
			};
			const res: any = await this.clauseService.upsert(body);
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return false;
			}
			return true;
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
			return false;
		} finally {
			this.clauseBusy = false;
		}
	}

	private async loadTypes() {
		const resp: any = await this.typeProvider.read({ Take: 5000 });
		this.typeRows = resp?.data || resp || [];
	}

	private refreshExecutionTypes() {
		this.executionTypes = executionTypeOptions(this.typeRows, this.clauseList, this.editingClause?.IDParent);
		this.cdr.detectChanges();
	}

	private syncExecutionTypeRequired() {
		const control = this.clauseForm.get('IDExecutionType');
		if (!control) return;
		if (this.clauseForm.get('IsTask')?.value) control.setValidators([Validators.required]);
		else control.clearValidators();
		control.updateValueAndValidity({ emitEvent: false });
	}

	private focusClauseCode() {
		setTimeout(() => {
			const input = document.querySelector('ion-modal #Code') as HTMLInputElement | null;
			input?.focus();
			input?.select();
		}, 0);
	}
}
