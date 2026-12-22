import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input } from '@angular/core';
import { FormBuilder, FormControl, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AlertController, LoadingController, ModalController, NavController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { LIST_ContractTemplateProvider } from 'src/app/services/static/services.service';
import { normalizeTypeId, partitionCrmServiceTypeTree } from '../../crm-service-type.util';

@Component({
	selector: 'app-template-metadata-modal',
	templateUrl: './template-metadata-modal.page.html',
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class TemplateMetadataModalPage extends PageBase {
	@Input() item: any;
	serviceTypeList: any[] = [];

	constructor(
		public pageProvider: LIST_ContractTemplateProvider,
		public env: EnvService,
		public navCtrl: NavController,
		public route: ActivatedRoute,
		public modalController: ModalController,
		public alertCtrl: AlertController,
		public formBuilder: FormBuilder,
		public cdr: ChangeDetectorRef,
		public loadingController: LoadingController
	) {
		super();
		this.pageConfig.isDetailPage = true;
		this.formGroup = formBuilder.group({
			Id: new FormControl({ value: '', disabled: true }),
			IDServiceType: [null],
			Code: ['', Validators.required],
			Name: ['', Validators.required],
			Sort: [''],
			Remark: [''],
			ContentOfContract: [''],
		});
	}

	ngOnInit() {
		this.formGroup.patchValue({
			Id: this.item?.Id || '',
			IDServiceType: normalizeTypeId(this.item?.IDServiceType),
			Code: this.item?.Code || '',
			Name: this.item?.Name || '',
			Sort: this.item?.Sort ?? '',
			Remark: this.item?.Remark || '',
			ContentOfContract: this.item?.ContentOfContract || '',
		});
		this.formGroup.markAsPristine();
		this.pageConfig.showSpinner = false;
		this.env.getType('CRMServiceType', true).then((list) => {
			const root = (this.env as any).pv?.typeList?.find((d: any) => d.Code === 'CRMServiceType');
			this.serviceTypeList = partitionCrmServiceTypeTree(list || [], root?.Id ?? null).treeOptions;
		});
	}

	async saveChange() {
		if (this.formGroup.invalid) {
			this.env.showMessage('Name is required', 'warning');
			return;
		}
		const raw = this.formGroup.getRawValue();
		const body: any = {
			...(this.item || {}),
			Id: this.item?.Id || undefined,
			IDServiceType: normalizeTypeId(raw.IDServiceType),
			Code: String(raw.Code || '').trim(),
			Name: String(raw.Name || '').trim(),
			Sort: raw.Sort === '' || raw.Sort == null ? null : Number(raw.Sort),
			Remark: raw.Remark || '',
			ContentOfContract: this.item?.ContentOfContract || raw.ContentOfContract || '',
		};
		try {
			const saved: any = await this.pageProvider.save(body);
			if (saved?.Success === false) {
				this.env.showMessage(saved.Message || 'Error', 'danger');
				return;
			}
			this.env.showMessage('Saving completed!', 'success');
			await this.modalController.dismiss(saved?.Id ? saved : { ...body, Id: saved?.Id || this.item?.Id }, 'saved');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
	}
}
