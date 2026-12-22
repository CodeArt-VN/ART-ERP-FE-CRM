import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AlertController, LoadingController, ModalController, NavController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { LIST_ContractTemplateProvider } from 'src/app/services/static/services.service';
import { ContractEditorVariable } from 'src/app/components/contract-editor/contract-editor.util';

@Component({
	selector: 'app-template-compose-modal',
	templateUrl: './template-compose-modal.page.html',
	styleUrls: ['./template-compose-modal.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class TemplateComposeModalPage extends PageBase {
	@Input() item: any;
	@Input() canEdit = true;
	@Input() variables: ContractEditorVariable[] = [];

	documentHtml = '';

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
			ContentOfContract: [''],
		});
	}

	ngOnInit() {
		this.documentHtml = this.item?.ContentOfContract || '';
		this.formGroup.patchValue({ ContentOfContract: this.documentHtml });
		this.formGroup.markAsPristine();
		this.pageConfig.showSpinner = false;
	}

	onDocumentChange(value: string) {
		this.documentHtml = value ?? '';
		this.formGroup.get('ContentOfContract')?.setValue(this.documentHtml);
		this.formGroup.get('ContentOfContract')?.markAsDirty();
	}

	async saveChange() {
		if (!this.item?.Id) {
			this.env.showMessage('Save the contract template first, then add clauses', 'warning');
			return;
		}
		try {
			const html = this.documentHtml || this.formGroup.get('ContentOfContract')?.value || '';
			const saved: any = await this.pageProvider.save({
				...this.item,
				Id: this.item.Id,
				ContentOfContract: html,
			});
			if (saved?.Success === false) {
				this.env.showMessage(saved.Message || 'Error', 'danger');
				return;
			}
			this.item = { ...this.item, ContentOfContract: html };
			this.documentHtml = html;
			this.formGroup.markAsPristine();
			this.env.showMessage('Saving completed!', 'success');
			this.cdr.detectChanges();
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
	}
}
