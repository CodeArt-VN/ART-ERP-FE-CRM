import { Component, Renderer2, ChangeDetectionStrategy } from '@angular/core';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular/lazy';
import { EnvService } from 'src/app/services/core/env.service';
import { PageBase } from 'src/app/page-base';
import { BRA_BranchProvider } from 'src/app/services/static/services.service';
import { Location } from '@angular/common';
import { lib } from 'src/app/services/static/global-functions';
import { FormBuilder } from '@angular/forms';
import { AddressService } from 'src/app/services/custom/custom.service';
import { SYS_ConfigService } from 'src/app/services/custom/system-config.service';
import { MergeContactModalComponent } from './merge-contact-modal/merge-contact-modal.component';
import { CRM_ContactService } from '../.services/contact.service';

@Component({
	selector: 'app-business-partner',
	templateUrl: 'business-partner.page.html',
	styleUrls: ['business-partner.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class BusinessPartnerPage extends PageBase {
	branchList = [];
	statusList = [];
	findByValue = 'WorkPhone';
	mergeFunction = {
		isShowMergePopup: false,
		showSpinner: false,
		findBy: 'WorkPhone',
		items: [],
	};

	constructor(
		private renderer: Renderer2,
		public pageProvider: CRM_ContactService,
		public branchProvider: BRA_BranchProvider,
		public modalController: ModalController,
		public sysConfigService: SYS_ConfigService,
		public popoverCtrl: PopoverController,
		public alertCtrl: AlertController,
		public loadingController: LoadingController,
		public env: EnvService,
		public formBuilder: FormBuilder,
		public navCtrl: NavController,
		public location: Location,
		public addressService: AddressService
	) {
		super();
		this.pageConfig.ShowFeature = true;
	}

	departmentList = [];
	preLoadData(event = null) {
		if (!this.sort.Id) {
			this.sort.Id = 'Id';
			this.sortToggle('Id', true);
		}

		const pageTypeMap = {
			vendor: 'IsVendor',
			carrier: 'IsCarrier',
			distributor: 'IsDistributor',
			storer: 'IsStorer',
			outlet: 'IsOutlets',
			customer: 'IsCustomer',
		};
		this.query[pageTypeMap[this.pageConfig.pageName]] = true;

		this.query.IDOwner = this.pageConfig.canViewAllData ? 'all' : this.env.user.StaffID;

		Promise.all([
			this.branchProvider.read(),
			this.env.getStatus('BusinessPartner'),
			this.sysConfigService.getConfig(this.env.selectedBranch, ['ContactUsedApprovalModule']),
			this.addressService.getAddressSubdivision(),
		]).then((values: any) => {
			this.branchList = values[0]['data'];
			this.statusList = values[1];

			this.buildFlatTree(this.branchList, this.branchList, true).then((resp: any) => {
				this.branchList = resp;

				this.branchList.forEach((i) => {
					let prefix = '';
					for (let j = 1; j < i.level; j++) {
						prefix += '- ';
					}
					i.NamePadding = prefix + i.Name;
					if (i.Type == 'TitlePosition') {
						i.Flag = true;
					} else {
						this.departmentList.push(i);
					}
				});

				this.departmentList.forEach((i) => {
					i.IDs = [];
					this.getChildrenDepartmentID(i.IDs, i.Id);
				});

				this.departmentList.forEach((i) => {
					i.Query = JSON.stringify(i.IDs);
				});
				if (values[2]) {
					this.pageConfig = {
						...this.pageConfig,
						...values[2],
					};
					if (this.pageConfig.ContactUsedApprovalModule) {
						this.pageConfig.canApprove = false;
					}
				}
				super.preLoadData(event);
			});
		});
	}

	getChildrenDepartmentID(ids, id) {
		ids.push(id);
		let children = this.departmentList.filter((i) => i.IDParent == id);
		children.forEach((i) => {
			this.getChildrenDepartmentID(ids, i.Id);
		});
	}

	loadedData(event) {
		this.items.forEach((i) => {
			i.Department = lib.getAttrib(i.IDDepartment, this.branchList);
			i.JobTitle = lib.getAttrib(i.IDJobTitle, this.branchList);
			i.StatusText = lib.getAttrib(i.Status, this.statusList, 'Name', '--', 'Code');
			i.StatusColor = lib.getAttrib(i.Status, this.statusList, 'Color', 'dark', 'Code');
		});
		this.pageConfig.canSubmit = this.pageConfig.canSubmitBusinessPartnerForApproval;
		super.loadedData(event);
	}

	changeDuplicateKeywork(e) {
		const value = e?.detail?.value ?? e?.target?.value;
		if (value == 'WorkPhone') {
			this.findByValue = 'WorkPhone';
			delete this.query.TaxCode_eq;
		} else {
			this.findByValue = 'TaxCode';
			delete this.query.WorkPhone_eq;
		}
	}

	findByDuplicate() {
		// Do not set IgnoredBranch on this.query — it breaks branch filter on refresh/scroll.
		delete this.query.IgnoredBranch;

		const q = { FindBy: this.findByValue, IgnoredBranch: true };
		this.mergeFunction.items = [];
		this.mergeFunction.showSpinner = true;

		(this.pageProvider as CRM_ContactService)
			.findDuplicates(q)
			.then((data: any) => {
				this.mergeFunction.items = Array.isArray(data) ? data : [];
			})
			.catch((err) => {
				this.mergeFunction.items = [];
				this.env.showMessage(err, 'danger');
			})
			.finally(() => {
				this.mergeFunction.showSpinner = false;
			});
	}

	trackByDuplicateValue(_: number, item: { Value?: string }) {
		return item?.Value;
	}

	// Toolbar calls page.merge() — PageBase.merge() is empty.
	merge() {
		this.showMergePopup();
	}

	async showMergePopup(e = null) {
		if (!this.selectedItems?.length || this.selectedItems.length < 2) {
			this.env.showMessage('Please select at least 2 contacts to merge', 'warning');
			return;
		}

		const modal = await this.modalController.create({
			component: MergeContactModalComponent,
			cssClass: 'form-2columns',
			breakpoints: [0, 0.25, 0.5, 0.75, 1],
			initialBreakpoint: 0.75,
			handleBehavior: 'cycle',
			expandToScroll: false,
			componentProps: {
				contactIds: this.selectedItems.map((i) => i.Id),
			},
		});
		await modal.present();
		const { role } = await modal.onWillDismiss();
		if (role === 'merged') {
			this.refresh();
		}
	}

	async export() {
		if (this.pageConfig.pageName == 'vendor') {
			this.submitAttempt = true;
			try {
				await (this.pageProvider as CRM_ContactService).exportVendors(this.query);
			} finally {
				this.submitAttempt = false;
			}
			return;
		}
		super.export();
	}

	async import(event) {
		if (this.pageConfig.pageName == 'vendor') {
			const file = event?.target?.files?.[0];
			if (!file) return;
			this.submitAttempt = true;
			try {
				await (this.pageProvider as CRM_ContactService).importVendors(file);
				this.refresh();
			} finally {
				this.submitAttempt = false;
			}
			return;
		}
		super.import(event);
	}
}
