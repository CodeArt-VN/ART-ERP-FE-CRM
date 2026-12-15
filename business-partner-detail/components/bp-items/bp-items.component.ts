import { Component, ChangeDetectorRef, Input, Output, EventEmitter, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormControl, FormArray } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AlertController, LoadingController, ModalController, NavController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { WMS_ItemProvider } from 'src/app/services/static/services.service';
import { PROD_ItemInVendorService } from 'src/app/pages/PROD/.services/prod-item-in-vendor.service';

import { concat, of, Subject } from 'rxjs';
import { catchError, distinctUntilChanged, mergeMap, switchMap, tap } from 'rxjs/operators';
import { ItemPickerPage } from 'src/app/pages/WMS/item-picker/item-picker.page';

@Component({
	selector: 'app-bp-items',
	templateUrl: './bp-items.component.html',
	styleUrls: ['./bp-items.component.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class BPItemsComponent extends PageBase {
	@ViewChild('importfile') importfile: any;
	@Input() canEdit;
	@Input() idPriceList;
	_bpId;
	@Input() set bpId(value) {
		this._bpId = value;
	}
	AcceptFile = '.xlsx';
	constructor(
		public pageProvider: PROD_ItemInVendorService,
		public itemProvider: WMS_ItemProvider,
		public env: EnvService,
		public route: ActivatedRoute,
		public alertCtrl: AlertController,
		public navCtrl: NavController,
		public formBuilder: FormBuilder,
		public cdr: ChangeDetectorRef,
		public loadingController: LoadingController,
		public modalController: ModalController
	) {
		super();
		this.formGroup = formBuilder.group({
			Id: new FormControl({ value: '', disabled: true }),
			Items: this.formBuilder.array([]),
		});
		this.query.IgnoredBranch = true;
		this.query.IsPersonal = true;
		this.pageConfig.isForceCreate = true;
	}

	preLoadData(event?: any): void {
		this.id = this._bpId;
		this.query.IDVendor = this.id;
		super.preLoadData(event);
	}

	loadedData() {
		this.items.forEach((i) => {
			i.disabled = true;
		});
		this.formGroup.controls.Items = this.formBuilder.array([]);
		this.item = { Id: this.id };
		super.loadedData();
		this.setItems();
		this.pageConfig.canEdit = this.canEdit;
		//if (!this.canEdit) this.formGroup?.disable();
		this.itemList$ = concat(of(this.items), of([]));
		this.itemSearch();
	}

	setItems() {
		this.items.forEach((c) => {
			this.addItem(c);
		});
	}

	addItem(it, doSave = false) {
		let groups = <FormArray>this.formGroup.controls.Items;
		let group = this.formBuilder.group({
			IDVendor: this.id,
			Id: it.Id,
			_Item: it._Item,
			IDParent: it.IDParent,
			Checked: false,
			Name: it.Name,
			Price: [],
		});

		groups.push(group);
		if (doSave) {
			group.controls.IDParent.markAsDirty();
			group.controls.Name.markAsDirty();
			// group.controls.IsPersonal.markAsDirty();
			// group.controls.PersonInfo['controls'].WorkPhone.markAsDirty();
			// group.controls.PersonInfo['controls'].Gender.markAsDirty();
		}
	}

	removeItem(index) {
		this.env
			.showPrompt('Are you sure you want to delete this item?', null, 'Delete Item')
			.then((_) => {
				let groups = <FormArray>this.formGroup.controls.Items;
				let Ids = [];
				Ids.push({ Id: groups.controls[index]['controls'].Id.value });
				this.pageProvider.delete(Ids).then((resp) => {
					groups.removeAt(index);
					this.env.publishEvent({ Code: this.pageConfig.pageName });
					this.env.showMessage('Deleted!', 'success');
				});
			})
			.catch((_) => {});
	}

	deleteSelectedRows() {
		this.env
			.showPrompt('Are you sure you want to delete selected items?', null, 'Delete Product')
			.then((_) => {
				let groups = <FormArray>this.formGroup.controls.Items;
				let Ids = [];
				Ids = groups
					.getRawValue()
					.filter((d) => d.Checked)
					.map((d) => {
						return { Id: d.Id };
					});
				this.pageProvider.delete(Ids).then((resp) => {
					this.env.publishEvent({ Code: this.pageConfig.pageName });
					this.env.showMessage('Deleted!', 'success');
				});
			})
			.catch((_) => {});
	}

	itemList$;
	itemListLoading = false;
	itemListInput$ = new Subject<string>();
	itemListSelected = [];

	itemSearch() {
		this.itemListLoading = false;
		this.itemList$ = concat(
			of(this.itemListSelected),
			this.itemListInput$.pipe(
				distinctUntilChanged(),
				tap(() => (this.itemListLoading = true)),
				switchMap((term) =>
					this.itemProvider.search({ Take: 20, Skip: 0, Keyword: term }).pipe(
						catchError(() => of([])), // empty list on error
						tap(() => (this.itemListLoading = false))
					)
				)
			)
		);
	}

	onClickImport() {
		this.importfile.nativeElement.value = '';
		this.importfile.nativeElement.click();
	}
	importFileChange(event) {
		const formData: FormData = new FormData();
		formData.append('fileKey', event.target.files[0], event.target.files[0].name);
		this.env
			.showLoading('Please wait for a few moments', this.pageProvider.importItemInVendor(this.id, formData))
			.then((resp: any) => {
				this.refresh();
				if (resp.ErrorList && resp.ErrorList.length) {
					let message = '';
					for (let i = 0; i < resp.ErrorList.length && i <= 5; i++)
						if (i == 5) message += '<br> Còn nữa...';
						else {
							const e = resp.ErrorList[i];
							message += '<br> ' + e.Id + '. Tại dòng ' + e.Line + ': ' + e.Message;
						}
					this.env
						.showPrompt(
							{
								code: '{value} error(s) during import: {value1}',
								value: { value: resp.ErrorList.length, value1: message },
							},
							'Do you want to review the items with errors?',
							'Data import error'
						)
						.then((_) => {
							this.downloadURLContent(resp.FileUrl);
						})
						.catch((e) => {});
				} else {
					this.env.showMessage('Import completed!', 'success');
				}
			})
			.catch((err) => {
				if (err.statusText == 'Conflict') {
					this.downloadURLContent(err._body);
				}
			});
	}

	async openItemModel() {
		const modal = await this.modalController.create({
			component: ItemPickerPage,
			componentProps: {
				id: this.id,
			},
			cssClass: 'form-2columns',
			breakpoints: [0, 0.25, 0.5, 0.75, 1],
			initialBreakpoint: 0.75,
			handleBehavior: 'cycle',
			expandToScroll: false,
		});

		await modal.present();
		const { data } = await modal.onWillDismiss();

		if (data && data.length) {
			let postDTO = {
				IDVendor: this.id,
				Items: data.map((i) => ({ Id: i.Id })),
			};

			this.env
				.showLoading('Please wait for a few moments', this.pageProvider.save(postDTO))
				.then((response: any) => {
					this.submitAttempt = false;
					this.env.publishEvent({ Code: this.pageConfig.pageName });
					this.env.showMessage('Items added successfully', 'success');
				})
				.catch((err) => {
					this.submitAttempt = false;
				});
		}
	}
}
