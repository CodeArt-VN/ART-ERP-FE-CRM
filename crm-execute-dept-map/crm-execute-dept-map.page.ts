import { ChangeDetectionStrategy, ChangeDetectorRef, Component } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { Location } from '@angular/common';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { CRM_ExecuteDeptMapProvider, SYS_TypeProvider } from 'src/app/services/static/services.service';
import {
	companyBranchTreeConfig,
	companyBranches,
	companyIdOfBranch,
	executingUnitBranchTreeConfig,
	workClassificationRows,
} from '../crm-execution-type.util';

@Component({
	selector: 'app-crm-execute-dept-map',
	templateUrl: './crm-execute-dept-map.page.html',
	styleUrls: ['./crm-execute-dept-map.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class CrmExecuteDeptMapPage extends PageBase {
	typeRows: any[] = [];
	mapRows: any[] = [];

	get selectedCompanyId(): number | null {
		return Number(this.formGroup?.get('IDCompany')?.value) || null;
	}

	get companyTreeConfig() {
		return companyBranchTreeConfig(this.env.selectedBranch?.Id);
	}

	get unitTreeConfig() {
		return executingUnitBranchTreeConfig(this.selectedCompanyId);
	}

	constructor(
		public pageProvider: CRM_ExecuteDeptMapProvider,
		public typeProvider: SYS_TypeProvider,
		public formBuilder: FormBuilder,
		public modalController: ModalController,
		public popoverCtrl: PopoverController,
		public alertCtrl: AlertController,
		public loadingController: LoadingController,
		public env: EnvService,
		public navCtrl: NavController,
		public location: Location,
		public cdr: ChangeDetectorRef
	) {
		super();
		this.formGroup = formBuilder.group({
			IDCompany: [null],
		});
		this.pageConfig.dividers = [
			{
				fields: ['OrderTypeId'],
				dividerFn: (record, recordIndex, records) => {
					const prev = recordIndex === 0 ? null : records[recordIndex - 1]?.OrderTypeId;
					if (prev === record.OrderTypeId) return null;
					return record.OrderTypeName || '';
				},
			},
		];
	}

	preLoadData(event?: any): void {
		this.pageConfig.sort = [
			{ Dimension: 'OrderTypeId', Order: 'ASC' },
			{ Dimension: 'Sort', Order: 'ASC' },
			{ Dimension: 'Id', Order: 'ASC' },
		];
		this.getPagePermission('crm-execute-dept-map');
		this.pageConfig.isShowSearch = false;
		this.pageConfig.ShowAdd = false;
		this.pageConfig.ShowSearch = false;
		this.pageConfig.ShowImport = false;
		this.pageConfig.ShowExport = false;
		this.pageConfig.ShowDelete = false;
		this.pageConfig.ShowCopy = false;
		this.pageConfig.ShowArchive = false;
		this.pageConfig.ShowChangeBranch = false;
		this.pageConfig.ShowSubmit = false;
		this.pageConfig.ShowApprove = false;
		this.pageConfig.ShowDisapprove = false;
		this.pageConfig.ShowMerge = false;
		this.pageConfig.ShowSplit = false;
		this.pageConfig.ShowCancel = false;
		const companies = companyBranches(this.env.branchList);
		const selectedCompany =
			companyIdOfBranch(this.env.branchList, this.env.selectedBranch?.Id) || companies[0]?.Id || null;
		this.formGroup.patchValue({ IDCompany: selectedCompany }, { emitEvent: false });
		this.reloadMapping();
	}

	async reloadMapping() {
		this.pageConfig.showSpinner = true;
		const companyId = Number(this.formGroup.get('IDCompany')?.value) || 0;
		try {
			const typeResp: any = await this.typeProvider.read({ Take: 5000 });
			this.typeRows = typeResp?.data || typeResp || [];
			const mapResp: any = companyId
				? await this.pageProvider.read({ IDBranch: companyId, IsDeleted: false, Take: 500 })
				: { data: [] };
			this.mapRows = (mapResp?.data || mapResp || []).filter((row: any) => !row.IsDeleted);
			this.items = workClassificationRows(this.typeRows).map((type) => {
				const mapped = this.mapRows.find((row) => Number(row.IDExecutionType) === Number(type.Id));
				return {
					Id: type.Id,
					Name: type.Name,
					Sort: type.Sort,
					OrderTypeId: type.OrderTypeId,
					OrderTypeName: type.OrderTypeName,
					MapId: mapped?.Id || null,
					IDDepartment: mapped?.IDDepartment || null,
					form: this.formBuilder.group({ IDDepartment: [mapped?.IDDepartment || null] }),
				};
			});
		} catch (err: any) {
			this.items = [];
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		} finally {
			this.pageConfig.isEndOfData = true;
			this.loadedData();
			this.cdr.detectChanges();
		}
	}

	refresh(event = null) {
		this.reloadMapping();
	}

	onCompanyChange() {
		this.reloadMapping();
	}

	async onDepartmentChange(row: any) {
		const companyId = Number(this.formGroup.get('IDCompany')?.value) || 0;
		if (!companyId || !this.pageConfig.canEdit) return;
		const departmentId = Number(row.form.get('IDDepartment')?.value) || 0;
		try {
			if (!departmentId) {
				if (row.MapId) await this.pageProvider.delete([row.MapId]);
				row.MapId = null;
				row.IDDepartment = null;
				row.form.markAsPristine();
				this.env.showMessage('Saving completed!', 'success');
				return;
			}
			const saved: any = await this.pageProvider.save({
				Id: row.MapId || 0,
				IDBranch: companyId,
				IDExecutionType: row.Id,
				IDDepartment: departmentId,
				Name: row.Name,
				Code: row.Name,
			});
			row.MapId = saved?.Id || row.MapId;
			row.IDDepartment = departmentId;
			row.form.markAsPristine();
			this.env.showMessage('Saving completed!', 'success');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
			await this.reloadMapping();
		}
	}
}
