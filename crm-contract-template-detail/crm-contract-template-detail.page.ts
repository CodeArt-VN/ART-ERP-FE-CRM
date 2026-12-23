import { Component, ChangeDetectorRef, ElementRef, ViewChild, inject, ChangeDetectionStrategy } from '@angular/core';
import { Previewer } from 'pagedjs';
import { FormBuilder, FormControl, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { AlertController, LoadingController, ModalController, NavController, PopoverController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { DynamicScriptLoaderService } from 'src/app/services/custom/custom.service';
import { ContractTemplateClauseService } from 'src/app/services/crm/contract-template-clause.service';
import { LIST_ContractTemplateProvider } from 'src/app/services/static/services.service';
import { thirdPartyLibs } from 'src/app/services/static/thirdPartyLibs';
import { TemplateComposeModalPage } from './modals/template-compose-modal.page';
import { TemplateClauseAddModalPage } from './modals/template-clause-add-modal.page';
import { TemplateMetadataModalPage } from './modals/template-metadata-modal.page';
import {
	CRM_CONTRACT_TEMPLATE_TOKENS,
	buildTaskPaymentOverview,
	crmContractEditorVariables,
	previewTemplateHtml,
	publicTemplateRemark,
	unfilledTemplatePlaceholders,
	crmContractA4PreviewCss,
} from './crm-contract-template-detail.util';
import { clauseFactParts } from '../deal-detail/modals/contract-clause.util';
import { isMilestoneTask } from '../crm-execution-type.util';
import { ContractAiReviewPopoverComponent } from 'src/app/components/contract-ai-review/contract-ai-review.popover';
import { contractScanScoreColor, summarizeContractScans } from 'src/app/components/contract-ai-review/contract-ai-review.util';
import { crmServiceTypeDisplayName, findCrmServiceTypeById } from '../crm-service-type.util';

@Component({
	selector: 'app-crm-contract-template-detail',
	templateUrl: './crm-contract-template-detail.page.html',
	styleUrls: ['./crm-contract-template-detail.page.scss'],
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	providers: [ContractTemplateClauseService],
})
export class CrmContractTemplateDetailPage extends PageBase {
	clauseList: any[] = [];
	clauseRows: any[] = [];
	serviceTypeName = '';
	contentTokenList = CRM_CONTRACT_TEMPLATE_TOKENS;
	loadFailed = false;
	previewA4 = false;
	a4Paged = false;
	@ViewChild('a4Pages') a4Pages?: ElementRef<HTMLElement>;
	private openedCreateMetadata = false;
	private a4RenderId = 0;

	public templateClauseService = inject(ContractTemplateClauseService);
	private translate = inject(TranslateService);
	private dynamicScriptLoader = inject(DynamicScriptLoaderService);

	constructor(
		public pageProvider: LIST_ContractTemplateProvider,
		public env: EnvService,
		public navCtrl: NavController,
		public route: ActivatedRoute,
		public modalController: ModalController,
		public alertCtrl: AlertController,
		public formBuilder: FormBuilder,
		public cdr: ChangeDetectorRef,
		public loadingController: LoadingController,
		public popoverCtrl: PopoverController
	) {
		super();
		this.pageConfig.isDetailPage = true;
		this.localizeTokens();
		this.formGroup = formBuilder.group({
			Id: new FormControl({ value: '', disabled: true }),
			IDServiceType: [null],
			Code: ['', Validators.required],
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

	get clauseOverview() {
		return buildTaskPaymentOverview(this.clauseList);
	}

	clauseFactParts = clauseFactParts;
	isMilestoneClause = (row: any) => !!row?.IsTask && isMilestoneTask(row?.TaskType);

	get aiSummary() {
		return summarizeContractScans({
			content: this.formGroup?.get('ContentOfContract')?.value,
			clauses: this.clauseList,
		});
	}

	get aiScoreColor(): string {
		return contractScanScoreColor(this.aiSummary?.score10 || 0);
	}

	private loadServiceTypeName(): void {
		const id = this.formGroup?.get('IDServiceType')?.value;
		if (id == null || id === '') {
			this.serviceTypeName = '';
			return;
		}
		this.env
			.getType('CRMServiceType', true)
			.then((list) => {
				const root = (this.env as any).pv?.typeList?.find((d: any) => d.Code === 'CRMServiceType');
				this.serviceTypeName = crmServiceTypeDisplayName(findCrmServiceTypeById(id, list || []), list || [], root?.Id ?? null);
				this.cdr.detectChanges();
			})
			.catch(() => (this.serviceTypeName = ''));
	}

	get previewHtml(): string {
		return previewTemplateHtml(this.formGroup?.get('ContentOfContract')?.value, (code) => this.tokenLabel(code));
	}

	get previewLabels(): string[] {
		return unfilledTemplatePlaceholders(this.formGroup?.get('ContentOfContract')?.value).map((token) => this.tokenLabel(token.replace(/[\[\]]/g, '')));
	}

	get templateRemark(): string {
		return publicTemplateRemark(this.formGroup?.get('Remark')?.value, '');
	}

	ionViewWillEnter() {
		super.ionViewWillEnter();
		this.loadQuillPreviewStyle();
	}

	private loadQuillPreviewStyle(): void {
		if (document.querySelector('link[href*="quill.snow.css"]')) return;
		this.dynamicScriptLoader.loadResources([thirdPartyLibs.quill.source[0]]).catch(() => undefined);
	}

	loadAnItem(event = null) {
		this.id = typeof this.id == 'string' ? parseInt(this.id, 10) : this.id;
		if (this.id) {
			this.pageProvider
				.getAnItem(this.id, null)
				.then((ite) => {
					this.item = ite;
					this.loadedData(event);
				})
				.catch(() => {
					this.item = null;
					this.loadedData(event);
				});
			return;
		}
		super.loadAnItem(event);
	}

	private localizeTokens(): void {
		this.contentTokenList = CRM_CONTRACT_TEMPLATE_TOKENS.map((token) => ({
			...token,
			Name: this.translate.instant(token.Name),
			Group: this.translate.instant(token.Group),
			SubGroup: this.translate.instant(token.SubGroup),
		}));
	}

	editorVariables() {
		return crmContractEditorVariables((key) => this.translate.instant(key));
	}

	private tokenLabel(code: string): string {
		const variable = this.editorVariables().find((row) => row.code === code);
		if (variable) return variable.name;
		const token = this.contentTokenList.find((row) => row.Code === code);
		return token?.Name || code;
	}

	loadedData(event?: any, ignoredFromGroup?: boolean): void {
		super.loadedData(event, ignoredFromGroup);
		this.localizeTokens();
		this.scrubSeedRemark();
		const routeId = Number(this.id || 0);
		if (!this.item?.Id) {
			this.clauseList = [];
			this.clauseRows = [];
			this.loadFailed = routeId > 0;
			if (routeId === 0 && !this.openedCreateMetadata && this.pageConfig.canEdit) {
				this.openedCreateMetadata = true;
				setTimeout(() => this.openMetadata(), 0);
			}
		} else {
			this.loadFailed = false;
			this.loadClauses().catch(() => {});
			this.loadServiceTypeName();
			if (this.previewA4) setTimeout(() => this.renderA4Pages(), 0);
		}
	}

	private scrubSeedRemark(): void {
		const ctrl = this.formGroup?.get('Remark');
		const raw = String(ctrl?.value || '').trim();
		if (!raw) return;
		if (publicTemplateRemark(raw, '') !== '') return;
		ctrl.setValue('');
		if (this.item) this.item.Remark = '';
	}

	async openMetadata() {
		const modal = await this.modalController.create({
			component: TemplateMetadataModalPage,
			componentProps: { item: { ...(this.item || {}), ...this.formGroup.getRawValue() } },
			cssClass: 'form-1column',
			breakpoints: [0, 0.25, 0.5, 0.75, 1],
			initialBreakpoint: 0.75,
			handleBehavior: 'cycle',
			expandToScroll: false,
		});
		await modal.present();
		const { data, role } = await modal.onWillDismiss();
		if (role !== 'saved' || !data) return;
		const id = Number(data.Id || this.item?.Id || 0);
		if (id && !this.item?.Id) {
			this.navCtrl.navigateForward('/crm-contract-template/' + id);
			return;
		}
		await this.loadData();
	}

	togglePreviewView() {
		this.previewA4 = !this.previewA4;
		this.a4Paged = false;
		this.a4RenderId++;
		if (!this.previewA4) return;
		this.cdr.detectChanges();
		void this.renderA4Pages();
	}

	private async renderA4Pages() {
		const renderId = ++this.a4RenderId;
		const html = this.previewHtml;
		if (!this.previewA4 || !html) return;
		let target = this.a4Pages?.nativeElement;
		if (!target) {
			await new Promise((resolve) => setTimeout(resolve, 0));
			if (renderId !== this.a4RenderId) return;
			target = this.a4Pages?.nativeElement;
		}
		if (!target) return;
		target.innerHTML = '';
		try {
			const previewer = new Previewer();
			await previewer.preview('<div class="crm-a4-doc">' + html + '</div>', [{ 'crm-a4-preview.css': crmContractA4PreviewCss() }], target);
			if (renderId !== this.a4RenderId) return;
			this.a4Paged = target.querySelectorAll('.pagedjs_page').length > 0;
			this.cdr.detectChanges();
		} catch (err: any) {
			if (renderId !== this.a4RenderId) return;
			this.a4Paged = false;
			target.innerHTML = '';
			this.cdr.detectChanges();
		}
	}

	async openCompose() {
		if (!this.item?.Id) return;
		const modal = await this.modalController.create({
			component: TemplateComposeModalPage,
			componentProps: {
				item: { ...this.item, ContentOfContract: this.formGroup.get('ContentOfContract')?.value },
				canEdit: !!this.pageConfig.canEdit,
				variables: this.editorVariables(),
			},
			cssClass: 'crm-template-compose-modal',
		});
		await modal.present();
		await modal.onWillDismiss();
		await this.loadData();
	}

	async openClauseEdit(row: any) {
		if (!this.item?.Id || !row?.Id) return;
		const modal = await this.modalController.create({
			component: TemplateClauseAddModalPage,
			componentProps: {
				item: { ...this.item },
				clauses: this.clauseList,
				clause: { ...row },
			},
			cssClass: 'form-1column',
			breakpoints: [0, 0.25, 0.5, 0.75, 1],
			initialBreakpoint: 1,
			handleBehavior: 'cycle',
			expandToScroll: false,
		});
		await modal.present();
		const { role } = await modal.onWillDismiss();
		if (role === 'saved') await this.loadClauses();
	}

	async deleteClause(row: any, ev?: Event) {
		ev?.stopPropagation?.();
		if (!this.item?.Id || !this.pageConfig.canEdit || !row?.Id) return;
		try {
			await this.env.showPrompt('Do you want to delete?', row.Name, 'Delete');
		} catch {
			return;
		}
		try {
			const ids = this.clauseDeleteIds(row.Id);
			for (const id of ids) {
				await this.templateClauseService.delete(id);
			}
			this.env.showMessage('DELETE_RESULT_SUCCESS', 'success');
			await this.loadClauses();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
	}

	private clauseDeleteIds(id: number): number[] {
		const ids: number[] = [];
		const walk = (parentId: number) => {
			for (const row of this.clauseList || []) {
				if (Number(row.IDParent) === parentId) walk(Number(row.Id));
			}
			ids.push(parentId);
		};
		walk(Number(id));
		return ids;
	}

	async openClauseAdd() {
		if (!this.item?.Id || !this.pageConfig.canEdit) return;
		const modal = await this.modalController.create({
			component: TemplateClauseAddModalPage,
			componentProps: {
				item: { ...this.item },
				clauses: this.clauseList,
			},
			cssClass: 'form-1column',
			breakpoints: [0, 0.25, 0.5, 0.75, 1],
			initialBreakpoint: 1,
			handleBehavior: 'cycle',
			expandToScroll: false,
		});
		await modal.present();
		const { role } = await modal.onWillDismiss();
		if (role === 'saved') await this.loadClauses();
	}

	async openAiReview(ev: Event) {
		ev?.preventDefault?.();
		ev?.stopPropagation?.();
		const popover = await this.popoverCtrl.create({
			component: ContractAiReviewPopoverComponent,
			componentProps: {
				content: this.formGroup?.get('ContentOfContract')?.value || '',
				clauses: this.clauseList,
			},
			event: ev,
			cssClass: 'contract-ai-review-popover',
			dismissOnSelect: false,
		});
		await popover.present();
	}

	async loadData(event?: any) {
		return super.loadData(event);
	}

	async loadClauses(): Promise<void> {
		const id = Number(this.item?.Id || 0);
		if (!id) {
			this.clauseList = [];
			this.clauseRows = [];
			return;
		}
		try {
			this.clauseList = await this.templateClauseService.listByTemplate(id);
			const rows = (this.clauseList || []).map((row) => ({
				...row,
				IDParent: row.IDParent || null,
			}));
			this.clauseRows = ((await this.buildFlatTree(rows, this.clauseRows, this.isAllRowOpened)) as any[]) || [];
			this.cdr.detectChanges();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || 'Cannot get data', 'danger');
		}
	}
}
