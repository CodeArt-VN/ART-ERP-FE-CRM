import { Component, Input } from '@angular/core';
import { NavController, ModalController, AlertController, LoadingController } from '@ionic/angular';
import { ActivatedRoute } from '@angular/router';
import { FormBuilder } from '@angular/forms';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { CRM_HallBookingService } from '../.services/hall-booking.service';
import {
	bookingStatusColor,
	canonicalizeHallBookingStatus,
	defaultHallBookingListStatusSegment,
	hallBookingListTimeChip,
	HALL_BOOKING_PENDING_APPROVAL_STATUS,
	HALL_BOOKING_STATUS_PARENT,
} from './hall-booking.util';

@Component({
	selector: 'app-hall-booking-list-modal',
	templateUrl: './hall-booking-list-modal.page.html',
	styleUrls: ['./hall-booking-list-modal.page.scss'],
	standalone: false,
})
export class HallBookingListModalPage extends PageBase {
	/** Calendar-range bookings from parent. */
	@Input() bookings: any[] = [];
	/** SYS_Status children for HallBookingStatus. */
	@Input() statusList: any[] = [];
	@Input() pageConfigCanSubmit = false;
	@Input() pageConfigCanApprove = false;
	@Input() pageConfigCanDelete = false;
	@Input() pageConfigCanCancel = false;

	/** Full unfiltered set (local list; approve patches Status in place). */
	allBookings: any[] = [];
	/** Parent reloads calendar when true. */
	private dirty = false;

	constructor(
		public pageProvider: CRM_HallBookingService,
		public modalController: ModalController,
		public alertCtrl: AlertController,
		public loadingController: LoadingController,
		public env: EnvService,
		public navCtrl: NavController,
		public formBuilder: FormBuilder,
		public route: ActivatedRoute
	) {
		super();
		this.pageConfig.isDetailPage = false;
		// Unique from calendar pageName so cached query / list events do not collide.
		this.pageConfig.pageName = 'hall-booking-list';
		this.pageConfig.pageTitle = 'Hall-booking list';
		this.pageConfig.ShowAdd = false;
		this.pageConfig.ShowImport = false;
		this.pageConfig.ShowExport = false;
		this.pageConfig.ShowArchive = false;
		this.pageConfig.ShowCopy = false;
		this.pageConfig.ShowMerge = false;
		this.pageConfig.ShowSplit = false;
		this.pageConfig.ShowChangeBranch = false;
		this.pageConfig.ShowHelp = false;
		this.pageConfig.ShowSearch = true;
		this.pageConfig.ShowRefresh = true;
		// Local rows from parent — never leave the default PageBase spinner on.
		this.pageConfig.showSpinner = false;
		this.pageConfig.isEndOfData = true;
	}

	statusColor = (status: string) => bookingStatusColor(status, this.statusList);
	timeChip = (row: any) => hallBookingListTimeChip(row?.DateTimeFrom, row?.DateTimeTo);

	async preLoadData(event?: any): Promise<void> {
		this.pageConfig.pageTitle = 'Hall-booking list';
		this.pageConfig.canSubmit = !!(this.pageConfigCanSubmit || this.pageConfig.canSubmit);
		this.pageConfig.canApprove = !!(this.pageConfigCanApprove || this.pageConfig.canApprove);
		this.pageConfig.canDelete = !!(this.pageConfigCanDelete || this.pageConfig.canDelete);
		this.pageConfig.canCancel = !!(this.pageConfigCanCancel || this.pageConfig.canCancel);
		this.pageConfig.showSpinner = false;
		this.pageConfig.isEndOfData = true;
		// Drop calendar cached query noise (Keyword/Skip/…) — this modal filters locally only.
		this.query = { Take: 200, Skip: 0 };
		try {
			if (!this.statusList?.length) {
				try {
					this.statusList = (await this.env.getStatus(HALL_BOOKING_STATUS_PARENT)) || [];
				} catch {
					this.statusList = [];
				}
			}
			this.allBookings = (this.bookings || []).map((b) => ({
				...b,
				Status: canonicalizeHallBookingStatus(b?.Status) || b?.Status,
				Name: b?.HallName || b?.Name || 'Hall booking',
			}));
			const pendingCount = this.allBookings.filter(
				(b) => canonicalizeHallBookingStatus(b?.Status) === HALL_BOOKING_PENDING_APPROVAL_STATUS
			).length;
			const segment = defaultHallBookingListStatusSegment(pendingCount);
			if (segment !== 'All') {
				this.query.Status = segment;
			}
			this.applyItems();
		} finally {
			this.pageConfig.showSpinner = false;
			this.pageConfig.isEndOfData = true;
			this.loadedData(event);
		}
	}

	loadData(event?: any) {
		this.pageConfig.showSpinner = false;
		this.pageConfig.isEndOfData = true;
		this.applyItems();
		this.loadedData(event);
	}

	refresh(event?: any) {
		this.selectedItems = [];
		this.pageConfig.showSpinner = false;
		this.pageConfig.isEndOfData = true;
		this.applyItems();
		this.loadedData(event);
	}

	private applyItems() {
		let rows = [...(this.allBookings || [])];
		const statusFilter = this.query?.Status;
		if (statusFilter != null && statusFilter !== '') {
			const want = Array.isArray(statusFilter) ? statusFilter.map(String) : [String(statusFilter)];
			rows = rows.filter((b) => want.includes(canonicalizeHallBookingStatus(b?.Status)));
		}
		const textKeys = ['OpportunityName', 'Remark', 'Keyword'] as const;
		for (const key of textKeys) {
			const kw = String(this.query?.[key] || '')
				.trim()
				.toLowerCase();
			if (!kw) continue;
			rows = rows.filter((b) => {
				const hay =
					key === 'Keyword'
						? `${b?.OpportunityName || ''} ${b?.OpportunityCode || ''} ${b?.Name || ''} ${b?.Remark || ''} ${b?.ContactName || ''} ${b?.CustomerName || ''}`
						: String(b?.[key] || '');
				return hay.toLowerCase().includes(kw);
			});
		}
		this.items = [...rows];
	}

	onDatatableFilter(e: any) {
		const incoming = e?.query || {};
		Object.assign(this.query, incoming);
		Object.keys(this.query).forEach((key) => {
			const v = this.query[key];
			if (v == null || v === '' || (Array.isArray(v) && !v.length)) delete this.query[key];
		});
		this.selectedItems = [];
		this.applyItems();
	}

	pick(b: any) {
		return this.modalController.dismiss({ booking: b, saved: this.dirty });
	}

	closeList() {
		return this.modalController.dismiss({ saved: this.dirty });
	}

	/** actionConfirm value — hall names of selected rows (not deal name). */
	private confirmLabel() {
		const names = [
			...new Set(
				(this.selectedItems || [])
					.map((i) => String(i?.HallName || i?.Name || '').trim())
					.filter(Boolean)
			),
		];
		return names.join(', ') || 'Hall booking';
	}

	submitForApproval() {
		if (!this.pageConfig.canSubmit || !this.pageConfig.ShowSubmit || this.submitAttempt) return;
		this.env
			.actionConfirm('submit', this.selectedItems.length, this.confirmLabel(), this.pageConfig.pageTitle, () =>
				this.pageProvider.submitForApproval(this.selectedItems)
			)
			.then(() => {
				this.env.showMessage('Submit successfully!', 'success');
				this.patchSelectedStatus('Submitted');
			})
			.catch((err) => {
				if (err != 'User abort action') this.env.showMessage('Cannot submit, please try again', 'danger');
			});
	}

	approve() {
		if (!this.pageConfig.canApprove || !this.pageConfig.ShowApprove || this.submitAttempt) return;
		this.env
			.actionConfirm('approve', this.selectedItems.length, this.confirmLabel(), this.pageConfig.pageTitle, () =>
				this.pageProvider.approve(this.selectedItems)
			)
			.then(() => {
				this.env.showMessage('Approved successfully!', 'success');
				this.patchSelectedStatus('Confirmed');
			})
			.catch((err) => {
				if (err != 'User abort action') this.env.showMessage('Cannot approve, please try again', 'danger');
			});
	}

	disapprove() {
		if (!this.pageConfig.canApprove || !this.pageConfig.ShowDisapprove || this.submitAttempt) return;
		this.env
			.actionConfirm('disapprove', this.selectedItems.length, this.confirmLabel(), this.pageConfig.pageTitle, () =>
				this.pageProvider.disapprove(this.selectedItems)
			)
			.then(() => {
				this.env.showMessage('Disapprove successfully!', 'success');
				this.patchSelectedStatus('Unapproved');
			})
			.catch((err) => {
				if (err != 'User abort action') this.env.showMessage('Cannot disapprove, please try again', 'danger');
			});
	}

	/** Cancel API (Hủy) — service.cancel posts `{ Id }` per row. */
	cancel() {
		if (!this.pageConfig.canCancel || !this.pageConfig.ShowCancel || this.submitAttempt) return;
		this.env
			.actionConfirm('cancel', this.selectedItems.length, this.confirmLabel(), this.pageConfig.pageTitle, () =>
				this.pageProvider.cancel(this.selectedItems)
			)
			.then(() => {
				this.env.showMessage('Canceled successfully!', 'success');
				this.submitAttempt = false;
				this.patchSelectedStatus('Canceled');
			})
			.catch((err: any) => {
				if (err != 'User abort action') this.env.showMessage('Cannot cancel, please try again', 'danger');
			});
	}

	/** Soft-delete (IsDeleted) — drop rows immediately like PageBase.removeSelectedItems. */
	delete() {
		if (!this.pageConfig.ShowDelete) return;
		const selected = [...(this.selectedItems || [])];
		if (!selected.length) return;
		const idSet = new Set(
			selected.map((s) => Number(s?.Id)).filter((id) => Number.isFinite(id) && id > 0)
		);
		this.env
			.actionConfirm('delete', selected.length, this.confirmLabel(), this.pageConfig.pageTitle, () =>
				this.pageProvider.delete(selected)
			)
			.then(() => {
				this.env.showMessage('DELETE_RESULT_SUCCESS', 'success');
				this.allBookings = (this.allBookings || []).filter((b) => !idSet.has(Number(b?.Id)));
				this.selectedItems = selected;
				this.removeSelectedItems();
				this.applyItems();
				this.dirty = true;
			})
			.catch((err: any) => {
				if (err != 'User abort action') this.env.showMessage('DELETE_RESULT_FAIL', 'danger');
			});
	}

	private patchSelectedStatus(status: string) {
		const idSet = new Set(
			(this.selectedItems || []).map((s) => Number(s?.Id)).filter((id) => Number.isFinite(id) && id > 0)
		);
		const next = canonicalizeHallBookingStatus(status);
		this.allBookings = (this.allBookings || []).map((b) =>
			idSet.has(Number(b?.Id)) ? { ...b, Status: next } : b
		);
		this.selectedItems = [];
		this.dirty = true;
		this.applyItems();
	}
}
