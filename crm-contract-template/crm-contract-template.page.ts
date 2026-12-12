import { Component, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { LIST_ContractTemplateProvider } from 'src/app/services/static/services.service';
import { publicListRemark, templateHasContent } from './crm-contract-template.util';

@Component({
	selector: 'app-crm-contract-template',
	templateUrl: 'crm-contract-template.page.html',
	styleUrls: ['crm-contract-template.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class CrmContractTemplatePage extends PageBase {
	templateHasContent = templateHasContent;
	publicListRemark = publicListRemark;

	constructor(
		public pageProvider: LIST_ContractTemplateProvider,
		public modalController: ModalController,
		public popoverCtrl: PopoverController,
		public alertCtrl: AlertController,
		public loadingController: LoadingController,
		public env: EnvService,
		public navCtrl: NavController,
		public location: Location
	) {
		super();
	}

	preLoadData(event?: any): void {
		this.pageConfig.sort = [{ Dimension: 'Id', Order: 'DESC' }];
		this.pageConfig.pageIcon = 'layers-outline';
		super.preLoadData(event);
	}
}
