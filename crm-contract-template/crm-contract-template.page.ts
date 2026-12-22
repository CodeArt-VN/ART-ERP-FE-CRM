import { Component, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { LIST_ContractTemplateProvider } from 'src/app/services/static/services.service';
import { findCrmServiceTypeById, partitionCrmServiceTypeTree } from '../crm-service-type.util';
import { serviceTypeIcon } from '../deal/deal-list.util';
import { publicListRemark, templateHasContent, templateServiceTypeName } from './crm-contract-template.util';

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
	serviceTypeIcon = serviceTypeIcon;
	serviceTypesAll: any[] = [];
	private crmServiceTypeRootId: number | null = null;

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
		this.env
			.getType('CRMServiceType', true)
			.then((list) => {
				const root = (this.env as any).pv?.typeList?.find((d: any) => d.Code === 'CRMServiceType');
				this.crmServiceTypeRootId = root?.Id ?? null;
				this.serviceTypesAll = partitionCrmServiceTypeTree(list || [], this.crmServiceTypeRootId).all;
			})
			.finally(() => super.preLoadData(event));
	}

	serviceType(id: unknown): any {
		return findCrmServiceTypeById(id, this.serviceTypesAll);
	}

	serviceTypeName(id: unknown): string {
		return templateServiceTypeName(id, this.serviceTypesAll, this.crmServiceTypeRootId);
	}
}
