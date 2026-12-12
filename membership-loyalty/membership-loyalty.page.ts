import { Component, ChangeDetectionStrategy } from '@angular/core';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular/lazy';
import { EnvService } from 'src/app/services/core/env.service';
import { PageBase } from 'src/app/page-base';
import { CRM_PolLevelProvider } from 'src/app/services/static/services.service';
import { Location } from '@angular/common';
import { SortConfig } from 'src/app/interfaces/options-interface';
import { CRM_PolLevel } from 'src/app/models/model-list-interface';
import { CRM_MembershipLoyaltyService } from '../.services/membership-loyalty.service';

@Component({
	selector: 'app-membership-loyalty',
	templateUrl: 'membership-loyalty.page.html',
	styleUrls: ['membership-loyalty.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class MembershipLoyaltyPage extends PageBase {
	polLevelList = [];
	constructor(
		public pageProvider: CRM_MembershipLoyaltyService,
		public polLevelProvider: CRM_PolLevelProvider,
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
		Promise.all([this.polLevelProvider.read()]).then(([value]: any[]) => {
			this.polLevelList = value.data;
			super.preLoadData(event);
		});
	}

	loadedData(event) {
		super.loadedData(event);
	}

	LevelEvaluation() {
		const postDTO = { IDsMembershipLoyalty: this.selectedItems.map((d) => d.Id), IDsContact: null, force: true };
		this.env.showLoading('Evaluating levels...', this.pageProvider.levelEvaluation(postDTO)).then((res: any) => {
			this.env.showMessage('Level evaluation completed', 'success');
			this.refresh();
		});
	}
}
