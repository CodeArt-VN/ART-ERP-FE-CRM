import { Component, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { CRM_ContactProvider, CRM_ContractProvider } from 'src/app/services/static/services.service';
import { applyContractRowViews, contractStatusColor, indexById, isContractOverdue, missingIds, normalizeContractStatus } from './crm-contract.util';

@Component({
	selector: 'app-crm-contract',
	templateUrl: 'crm-contract.page.html',
	styleUrls: ['crm-contract.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class CrmContractPage extends PageBase {
	contractStatusColor = contractStatusColor;
	isContractOverdue = isContractOverdue;
	statusFilterList = [
		{ Id: 'Draft', Name: 'Draft' },
		{ Id: 'Submitted', Name: 'Submitted' },
		{ Id: 'Approved', Name: 'Approved' },
		{ Id: 'Unapproved', Name: 'Unapproved' },
		{ Id: 'Signed', Name: 'Signed' },
		{ Id: 'Canceled', Name: 'Canceled' },
		{ Id: 'Liquidated', Name: 'Liquidated' },
	];

	private contactById: { [id: number]: any } = {};

	constructor(
		public pageProvider: CRM_ContractProvider,
		public contactProvider: CRM_ContactProvider,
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
		this.pageConfig.pageIcon = 'document-text-outline';
		this.pageConfig.forceLoadData = true;
		super.preLoadData(event);
	}

	ionViewWillEnter(): void {
		if (this.pageConfig?.didEnter) {
			this.preLoadData();
		}
	}

	loadedData(event?: any, ignoredFromGroup?: boolean): void {
		super.loadedData(event, ignoredFromGroup);
		this.resolveNames()
			.catch(() => {})
			.then(() => {
				this.items = [...this.items];
			});
	}

	rowStatus(row: any): string {
		return normalizeContractStatus(row?.Status);
	}

	private async resolveNames() {
		const ids = missingIds(this.items, 'IDContact', this.contactById);
		if (ids.length) {
			const result: any = await this.contactProvider.read({ Id: JSON.stringify(ids), Take: ids.length });
			Object.assign(this.contactById, indexById(result.data));
		}
		applyContractRowViews(this.items, { contactById: this.contactById });
	}
}
