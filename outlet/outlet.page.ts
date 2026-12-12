import { Component, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular/lazy';
import { EnvService } from 'src/app/services/core/env.service';
import { PageBase } from 'src/app/page-base';
import { BRA_BranchProvider, CRM_ContactProvider } from 'src/app/services/static/services.service';
import { lib } from 'src/app/services/static/global-functions';
import { DataTableComponent } from 'src/app/components/data-table/data-table.component';
import { formatOutletAddressLine, hasOutletAddressContent, mapOutletNameFilterToCustomerName, nextIsPersonalFilter } from './outlet-filter.util';

@Component({
	selector: 'app-outlet',
	templateUrl: 'outlet.page.html',
	styleUrls: ['outlet.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class OutletPage extends PageBase {
	@ViewChild(DataTableComponent) dataTable: DataTableComponent;
	branchList = [];
	statusList = [];
	formatOutletAddressLine = formatOutletAddressLine;
	hasOutletAddressContent = hasOutletAddressContent;
	constructor(
		public pageProvider: CRM_ContactProvider,
		public branchProvider: BRA_BranchProvider,
		public modalController: ModalController,
		public popoverCtrl: PopoverController,
		public alertCtrl: AlertController,
		public loadingController: LoadingController,
		public env: EnvService,
		public navCtrl: NavController
	) {
		super();
	}

	departmentList = [];
	preLoadData() {
		if (!this.pageConfig.canSubmit) this.pageConfig.canSubmit = this.pageConfig.canSubmitBusinessPartnerForApproval;

		this.query.Status = '';
		if (!this.sort.Id) {
			this.sort.Id = 'Id';
			this.sortToggle('Id', true);
		}

		if (this.pageConfig.pageName == 'vendor') {
			this.query.IgnoredBranch = true;
			this.query.IsVendor = true;
		}
		if (this.pageConfig.pageName == 'carrier') {
			this.query.IgnoredBranch = true;
			this.query.IsCarrier = true;
		} else if (this.pageConfig.pageName == 'distributor') {
			this.query.IgnoredBranch = true;
			this.query.IsDistributor = true;
		} else if (this.pageConfig.pageName == 'storer') {
			this.query.IgnoredBranch = true;
			this.query.IsStorer = true;
		} else if (this.pageConfig.pageName == 'outlet') {
			this.query.IsOutlets = true;
			this.query.IDOwner = this.pageConfig.canViewAllData ? 'all' : this.env.user.StaffID;
		} else if (this.pageConfig.pageName == 'customer') {
			this.query.IsCustomer = true;
			this.query.IDOwner = this.pageConfig.canViewAllData ? 'all' : this.env.user.StaffID;
		} else if (this.pageConfig.pageName == 'outlet' || this.pageConfig.pageName == 'contact-mobile') {
			this.query.IDOwner = this.pageConfig.canViewAllData ? 'all' : this.env.user.StaffID;
		}

		Promise.all([this.branchProvider.read(), this.env.getStatus('BusinessPartner')]).then((values: any) => {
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

				//console.log(this.departmentList)
			});
			super.preLoadData(null);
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

		super.loadedData(event);
	}

	/** Name column filter maps to BE CustomerName (code / name / phone search). */
	onDatatableFilter(e) {
		super.onDatatableFilter({ ...e, query: mapOutletNameFilterToCustomerName(e?.query) });
	}

	/** Desktop filter-row icon: All → Individual → Organization → All. */
	toggleIsPersonalFilter(ev?: Event) {
		ev?.stopPropagation?.();
		this.setIsPersonalFilter(nextIsPersonalFilter(this.query.IsPersonal), true);
	}

	/**
	 * Popup radios (Individual / Organization / All — same labels as outlet-detail).
	 * When the filter sheet is open, only sync value; Apply submits with other fields.
	 */
	setIsPersonalFilter(value: boolean | '', refreshNow = false) {
		this.query.IsPersonal = value;
		const control = this.dataTable?.formGroup?.get('IsPersonal');
		if (control) {
			control.setValue(value === '' ? null : value, { emitEvent: false });
		}
		if (refreshNow || !this.dataTable?.filterSheetOpen) {
			this.refresh();
		}
	}
}
