import { Component } from '@angular/core';
import { Location } from '@angular/common';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { CRM_ContractProvider } from 'src/app/services/static/services.service';
import {
	ContractBucketCounts,
	ContractListBucket,
	contractMatchesBucket,
	contractStatusColor,
	countContractBuckets,
} from './crm-contract.util';

@Component({
	selector: 'app-crm-contract',
	templateUrl: 'crm-contract.page.html',
	styleUrls: ['crm-contract.page.scss'],
	standalone: false,
})
export class CrmContractPage extends PageBase {
	contractStatusColor = contractStatusColor;
	activeBucket: ContractListBucket = 'all';
	bucketCounts: ContractBucketCounts = { all: 0, draft: 0, review: 0, signed: 0, dueSoon: 0, closed: 0 };

	readonly bucketDefs: { code: ContractListBucket; label: string }[] = [
		{ code: 'all', label: 'All' },
		{ code: 'draft', label: 'Draft' },
		{ code: 'review', label: 'In review' },
		{ code: 'signed', label: 'Signed' },
		{ code: 'dueSoon', label: 'Due soon' },
		{ code: 'closed', label: 'Closed' },
	];

	constructor(
		public pageProvider: CRM_ContractProvider,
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
		super.preLoadData(event);
	}

	loadedData(event?: any, ignoredFromGroup?: boolean): void {
		super.loadedData(event, ignoredFromGroup);
		this.bucketCounts = countContractBuckets(this.items || []);
	}

	rowStatus(row: any): string {
		return String(row?.Status || 'Draft');
	}

	selectBucket(code: ContractListBucket): void {
		this.activeBucket = code;
	}

	get displayRows(): any[] {
		return (this.items || []).filter((r) => contractMatchesBucket(r, this.activeBucket));
	}
}
