import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { AlertController, LoadingController, ModalController, NavController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { ContractTemplateClauseService } from 'src/app/services/crm/contract-template-clause.service';
import { lib } from 'src/app/services/static/global-functions';
import { LIST_ContractTemplateProvider, SYS_TypeProvider } from 'src/app/services/static/services.service';
import { CONTRACT_TRIGGER_TYPES, clauseDateOnly, clauseNumberOrNull } from '../../deal-detail/modals/contract-clause.util';
import {
	executionTypeOptions,
	isMilestoneTask,
	isOrderLevelTask,
	taskTypeFromMilestone,
} from '../../crm-execution-type.util';

@Component({
	selector: 'app-template-clause-add-modal',
	templateUrl: './template-clause-add-modal.page.html',
	styleUrls: ['./template-clause-add-modal.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
	providers: [ContractTemplateClauseService],
})
export class TemplateClauseAddModalPage extends PageBase {
	@Input() item: any;
	@Input() clauses: any[] = [];
	@Input() clause: any;
	parentList: any[] = [];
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
		this.triggerTypes = CONTRACT_TRIGGER_TYPES.map((row) => ({ ...row, Name: this.translate.instant(row.Name) }));
		this.pageConfig.isDetailPage = true;
		this.formGroup = formBuilder.group({
			IDParent: [null],
			Name: ['', Validators.required],
			Remark: [''],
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

	get isEdit(): boolean {
		return !!this.clause?.Id;
	}

	get executionTypeLabel(): string {
		return isOrderLevelTask(this.typeRows, this.clauses, this.formGroup.get('IDParent')?.value)
			? 'Order type'
			: 'Work classification';
	}

	get showDueDate(): boolean {
		const isTask = !!this.formGroup.get('IsTask')?.value;
		const isPayment = !!this.formGroup.get('IsPaymentTerm')?.value;
		const trigger = this.formGroup.get('TriggerType')?.value;
		return isTask || (isPayment && trigger === 'DueDate');
	}

	async ngOnInit() {
		this.pageConfig.showSpinner = false;
		this.parentList = this.buildParentOptions();
		await this.loadTypes();
		if (this.isEdit) {
			this.formGroup.patchValue(
				{
					IDParent: this.clause.IDParent || null,
					Name: this.clause.Name || '',
					Remark: this.clause.Remark || '',
					IsPaymentTerm: !!this.clause.IsPaymentTerm,
					TriggerType: this.clause.TriggerType || 'OnSign',
					Percent: this.clause.Percent ?? null,
					Amount: this.clause.Amount ?? null,
					OffsetDays: this.clause.OffsetDays || 0,
					IsTask: !!this.clause.IsTask,
					IDExecutionType: this.clause.IDExecutionType || null,
					IsMilestone: isMilestoneTask(this.clause.TaskType),
					Duration: this.clause.Duration ?? null,
					DueDate: clauseDateOnly(this.clause.DueDate),
				},
				{ emitEvent: false }
			);
		}
		this.refreshExecutionTypes();
		this.formGroup.get('IDParent')?.valueChanges.subscribe(() => {
			this.formGroup.patchValue({ IDExecutionType: null }, { emitEvent: false });
			this.refreshExecutionTypes();
			this.syncExecutionTypeRequired();
		});
		this.formGroup.get('IsTask')?.valueChanges.subscribe(() => this.syncExecutionTypeRequired());
		this.syncExecutionTypeRequired();
		this.formGroup.markAsPristine();
	}

	async saveChange() {
		this.syncExecutionTypeRequired();
		if (this.formGroup.invalid) {
			this.formGroup.markAllAsTouched();
			Object.keys(this.formGroup.controls).forEach((key) => this.formGroup.get(key)?.markAsDirty());
			return;
		}
		const name = String(this.formGroup.get('Name')?.value || '').trim();
		if (!name) {
			this.formGroup.get('Name')?.setErrors({ required: true });
			this.formGroup.get('Name')?.markAsDirty();
			return;
		}
		if (!this.item?.Id) {
			this.env.showMessage('Save the contract template first, then add clauses', 'warning');
			return;
		}
		const parent = this.formGroup.get('IDParent')?.value;
		const isTask = !!this.formGroup.get('IsTask')?.value;
		const isPaymentTerm = !!this.formGroup.get('IsPaymentTerm')?.value;
		const executionType = isTask ? Number(this.formGroup.get('IDExecutionType')?.value) || null : null;
		const body = {
			...(this.isEdit ? this.clause : {}),
			IDContractTemplate: this.item.Id,
			IDParent: parent ? Number(parent) : null,
			Name: name,
			Remark: String(this.formGroup.get('Remark')?.value || '').trim(),
			ContentHtml: this.isEdit ? this.clause.ContentHtml || '' : '',
			IsTask: isTask,
			IsPaymentTerm: isPaymentTerm,
			TriggerType: isPaymentTerm ? this.formGroup.get('TriggerType')?.value || 'OnSign' : this.isEdit ? this.clause.TriggerType || 'OnSign' : 'OnSign',
			Percent: isPaymentTerm ? clauseNumberOrNull(this.formGroup.get('Percent')?.value) : this.isEdit ? this.clause.Percent : null,
			Amount: isPaymentTerm ? clauseNumberOrNull(this.formGroup.get('Amount')?.value) : this.isEdit ? this.clause.Amount : null,
			OffsetDays: isPaymentTerm ? Number(this.formGroup.get('OffsetDays')?.value) || 0 : this.isEdit ? this.clause.OffsetDays || 0 : 0,
			TaskType: isTask ? taskTypeFromMilestone(!!this.formGroup.get('IsMilestone')?.value) : null,
			Duration: isTask ? clauseNumberOrNull(this.formGroup.get('Duration')?.value) : null,
			IDExecutionType: executionType,
			DueDate: this.showDueDate ? clauseDateOnly(this.formGroup.get('DueDate')?.value) : this.isEdit ? clauseDateOnly(this.clause.DueDate) : null,
			Sort: this.isEdit ? this.clause.Sort : (this.clauses?.length || 0) + 1,
			Id: this.isEdit ? this.clause.Id : null,
		};
		try {
			const res: any = await this.clauseService.upsert(body);
			if (res?.Success === false) {
				this.env.showMessage(res.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Saving completed!', 'success');
			await this.modalController.dismiss(res?.Item || body, 'saved');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
	}

	private async loadTypes() {
		const resp: any = await this.typeProvider.read({ Take: 5000 });
		this.typeRows = resp?.data || resp || [];
	}

	private refreshExecutionTypes() {
		this.executionTypes = executionTypeOptions(this.typeRows, this.clauses, this.formGroup.get('IDParent')?.value);
		this.cdr.detectChanges();
	}

	private syncExecutionTypeRequired() {
		const control = this.formGroup.get('IDExecutionType');
		if (!control) return;
		if (this.formGroup.get('IsTask')?.value) control.setValidators([Validators.required]);
		else control.clearValidators();
		control.updateValueAndValidity({ emitEvent: false });
	}

	private buildParentOptions(): any[] {
		const blocked = this.blockedParentIds();
		const rows = (this.clauses || [])
			.filter((row) => !blocked.has(Number(row.Id)))
			.map((row) => ({
				Id: row.Id,
				IDParent: row.IDParent || null,
				Name: row.Name,
				Sort: row.Sort,
			}));
		const treeItems: any[] = [];
		lib.buildSubNode(rows, treeItems, null, true);
		treeItems.forEach((row) => {
			const parent = treeItems.find((item) => item.Id == row.IDParent);
			row.show = !parent || !!(parent.show && parent.showdetail);
			row.HasChild = rows.some((item) => item.IDParent == row.Id);
		});
		return treeItems;
	}

	private blockedParentIds(): Set<number> {
		const blocked = new Set<number>();
		const selfId = Number(this.clause?.Id || 0);
		if (!selfId) return blocked;
		blocked.add(selfId);
		const walk = (parentId: number) => {
			for (const row of this.clauses || []) {
				if (Number(row.IDParent) === parentId) {
					blocked.add(Number(row.Id));
					walk(Number(row.Id));
				}
			}
		};
		walk(selfId);
		return blocked;
	}
}
