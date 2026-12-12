import { CRM_PolLevelService } from 'src/app/pages/CRM/.services/pol-level.service';
import { Component, ChangeDetectorRef, ViewChild, ElementRef, QueryList, ViewChildren, ChangeDetectionStrategy } from '@angular/core';
import { NavController, LoadingController, AlertController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { ActivatedRoute } from '@angular/router';
import { EnvService } from 'src/app/services/core/env.service';
import { FormBuilder, Validators, FormControl, FormArray } from '@angular/forms';
import { CommonService } from 'src/app/services/core/common.service';
import { CRM_PolLevelGroupProvider, CRM_PolLevelProvider } from 'src/app/services/static/services.service';
import { environment } from 'src/environments/environment';
import { DynamicScriptLoaderService } from 'src/app/services/custom/custom.service';
import { thirdPartyLibs } from 'src/app/services/static/thirdPartyLibs';

declare var Quill: any;

@Component({
	selector: 'app-level-policy-detail',
	templateUrl: './level-policy-detail.page.html',
	styleUrls: ['./level-policy-detail.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class LevelPolicyDetailPage extends PageBase {
	Image: any;
	noImage = 'assets/avartar-empty.jpg';
	imageServer = environment.posImagesServer;
	triggerModeList = [];
	polLevelGroupList = [];

	constructor(
		public polLevelService: CRM_PolLevelService,
		public pageProvider: CRM_PolLevelProvider,
		public polLevelGroupProvider: CRM_PolLevelGroupProvider,
		public env: EnvService,
		public navCtrl: NavController,
		public route: ActivatedRoute,
		public alertCtrl: AlertController,
		public formBuilder: FormBuilder,
		public cdr: ChangeDetectorRef,
		public loadingController: LoadingController,
		public commonService: CommonService,
		private dynamicScriptLoaderService: DynamicScriptLoaderService
	) {
		super();
		this.pageConfig.isDetailPage = true;

		this.formGroup = formBuilder.group({
			// IDBranch: [this.env.selectedBranch],
			IDPolLevelGroup: [''],
			Id: new FormControl({ value: '', disabled: true }),
			Code: [''],
			Name: ['', Validators.required],
			Remark: [''],
			Sort: [''],
			IsDisabled: new FormControl({ value: '', disabled: true }),
			IsDeleted: new FormControl({ value: '', disabled: true }),
			CreatedBy: new FormControl({ value: '', disabled: true }),
			CreatedDate: new FormControl({ value: '', disabled: true }),
			ModifiedBy: new FormControl({ value: '', disabled: true }),
			ModifiedDate: new FormControl({ value: '', disabled: true }),
			Level: [''],
			Amount: [''],
			Image: [null],
			Icon: [''],
			Color: [''],
			TriggerMode: [''],
			NextRun: [''],
			EvalPeriod: [''],
			RetainThresholdAmount: [''],
		});
	}

	preLoadData(event?: any): void {
		Promise.all([this.env.getType('TriggerMode'), this.polLevelGroupProvider.read()]).then((values: any) => {
			this.triggerModeList = values[0];
			this.polLevelGroupList = values[1].data;
			super.preLoadData(event);
		});
	}

	loadedData(event?: any, ignoredFromGroup?: boolean): void {
		super.loadedData();
		this.item.LevelBenefits = [];
		console.log(this.item);
	}

	segmentView = 's1';
	segmentChanged(ev: any) {
		this.segmentView = ev.detail.value;
	}

	saveChange() {
		return this.saveChange2();
	}

	@ViewChild('uploadImage') uploadImage: any;
	onClickUpload() {
		this.uploadImage.nativeElement.value = '';
		this.uploadImage.nativeElement.click();
	}

	onFileSelected = (event) => {
		if (event.target.files.length == 0) {
			return;
		}
		this.polLevelService.uploadImage(event.target.files[0]).then((result: any) => {
			if (result != null) {
				this.env.showMessage('Upload success', 'success');
				const envImage = result; // environment.posImagesServer +
				this.formGroup.controls.Image.setValue(envImage);
				this.formGroup.controls.Image.markAsDirty();
				this.saveChange();
			} else {
				this.env.showMessage('Upload failed', 'success');
			}
		});
	};

	addLine() {}
}
