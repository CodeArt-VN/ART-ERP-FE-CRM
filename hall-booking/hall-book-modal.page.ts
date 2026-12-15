import { ChangeDetectorRef, Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AlertController, LoadingController, ModalController, NavController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { CRM_ContactProvider, CRM_HallProvider, CRM_OpportunityProvider } from 'src/app/services/static/services.service';
import { CRM_HallBookingService } from '../.services/hall-booking.service';
import {
	HallEventSlotInput,
	bookableHallSelectOptions,
	bookModalStatusValue,
	defaultHoldUntil,
	buildHallBookBatchPayload,
	groupOppBookingsIntoEventSlots,
	HALL_BOOKING_EDITABLE_STATUSES,
	HALL_BOOKING_STATUS_PARENT,
	canRemoveHallBookSchedule,
	hallBookModalCanSave,
	hallBookModalExpandedIndexes,
	hallBookingActionConfirmLabel,
	hallBookingGroupActionFlags,
	hallBookingIdsForGroupAction,
	hallBookingIdsFromSlotMap,
	isHallBookingScheduleEditable,
	multiHallDayBookFormErrors,
	newBookingGroupCode,
	adjustEventSlotToAfterFrom,
	bookingStatusColor,
	canonicalizeHallBookingStatus,
	hallScheduleItemTitle,
	hallScheduleItemWhenLabel,
	parseDateTimeLocal,
	scheduleHallOverlapErrors,
	shiftExpandedSlotIndexesAfterRemove,
	toDateTimeLocalValue,
	toggleExpandedSlotIndex,
} from './hall-booking.util';

@Component({
	selector: 'app-hall-book-modal',
	templateUrl: './hall-book-modal.page.html',
	styleUrls: ['./hall-book-modal.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class HallBookModalPage extends PageBase {
	@Input() hall: any;
	@Input() booking: any;
	@Input() centers: any[] = [];
	@Input() defaultFrom = '';
	@Input() defaultTo = '';
	/** Multi-hall seed from grid drag-select (plan B). Empty → use single `hall`. */
	@Input() defaultHallIds: number[] = [];
	/** Same branch scope as calendar (`selectedBranchAndChildren` JSON), not a single parent id. */
	@Input() branchQuery: any = null;
	/** Preloaded bookable leaves from the calendar page — preferred over a second Hall API call. */
	@Input() hallOptions: any[] = [];
	/** Parent page form permissions for B5 direct approve. */
	@Input() pageConfigCanSubmit = false;
	@Input() pageConfigCanApprove = false;
	@Input() pageConfigCanDelete = false;
	/**
	 * Deep-link create from calendar/ledger: keep existing deal schedules collapsed
	 * and append one new slot seeded from hall + defaultFrom/To.
	 */
	@Input() appendNewSlot = false;

	busy = false;
	/** True after canceling a schedule so parent calendar reloads even if user only Close. */
	private bookingsMutated = false;
	statusOptions: { Code: string; Name: string }[] = HALL_BOOKING_EDITABLE_STATUSES.map((Code) => ({ Code, Name: Code }));
	/** SYS_Status children — Color for item badge. */
	statusList: any[] = [];
	hallList: any[] = [];
	/** Detail Ids loaded for this opp cluster — orphans after save are cancelled. */
	loadedBookingIds: number[] = [];
	sharedBookingGroupCode = '';
	/** Expanded schedule indexes when multi-item list (sale-order3 cart pattern). */
	expandedSlotIndexes: number[] = [];
	/** Create flow: pick existing opp or customer → new opp. Edit locks opp. */
	oppLocked = false;
	createSource: 'none' | 'existing' | 'customer' = 'none';
	/** Read-only audit for Other information (plain text). */
	audit: {
		Id?: number;
		CreatedBy?: string;
		CreatedDate?: any;
		ModifiedBy?: string;
		ModifiedDate?: any;
	} | null = null;
	/** Last From value per schedule index — used to keep duration when From moves past To. */
	private prevFromByIndex: Record<number, string> = {};

	_OppDataSource = this.buildSelectDataSource((term) =>
		this.opportunityProvider.search({
			Take: 20,
			Skip: 0,
			Keyword: term,
		})
	);

	_ContactDataSource = this.buildSelectDataSource((term) =>
		this.contactProvider.search({
			Take: 20,
			Skip: 0,
			Keyword: term,
		})
	);

	constructor(
		public pageProvider: CRM_HallBookingService,
		public hallProvider: CRM_HallProvider,
		public opportunityProvider: CRM_OpportunityProvider,
		public contactProvider: CRM_ContactProvider,
		public env: EnvService,
		public navCtrl: NavController,
		public route: ActivatedRoute,
		public modalController: ModalController,
		public alertCtrl: AlertController,
		public formBuilder: FormBuilder,
		public cdr: ChangeDetectorRef,
		public loadingController: LoadingController
	) {
		super();
		this.pageConfig.isDetailPage = true;
		this.pageConfig.pageName = 'hall-booking';
		this.pageConfig.pageTitle = 'Book schedule';
		this.pageConfig.ShowAdd = false;
		this.pageConfig.ShowImport = false;
		this.pageConfig.ShowExport = false;
		this.pageConfig.ShowArchive = false;
		this.pageConfig.ShowDelete = false;
		this.pageConfig.ShowCopy = false;
		this.pageConfig.ShowMerge = false;
		this.pageConfig.ShowSplit = false;
		this.pageConfig.ShowChangeBranch = false;
		this.pageConfig.ShowHelp = false;
		this.pageConfig.ShowSearch = false;
		this.pageConfig.ShowRefresh = false;
		this.pageConfig.ShowHistory = false;
		this.pageConfig.ShowSubmit = true;
		this.pageConfig.ShowApprove = true;
		this.pageConfig.ShowDisapprove = true;
		this.pageConfig.ShowDelete = false;
		this.pageConfig.ShowCancel = false;
		this.formGroup = formBuilder.group({
			IDOpportunity: [null, Validators.required],
			_IDContact: [null],
			DaySlots: formBuilder.array([]),
		});
	}

	get daySlots(): FormArray {
		return this.formGroup.get('DaySlots') as FormArray;
	}

	get daySlotGroups(): FormGroup[] {
		return (this.daySlots?.controls || []) as FormGroup[];
	}

	get isEdit(): boolean {
		return this.loadedBookingIds.length > 0 || Number(this.booking?.Id || 0) > 0;
	}

	/** Selected opportunity row for the cart-style card. */
	get oppCard(): { Id: number; Name: string; Code?: string } | null {
		const selected = this._OppDataSource?.selected?.[0];
		if (selected?.Id) {
			return { Id: Number(selected.Id), Name: selected.Name || String(selected.Id), Code: selected.Code };
		}
		const id = Number(this.formGroup?.getRawValue()?.IDOpportunity || this.booking?.IDOpportunity || 0);
		if (!Number.isFinite(id) || id <= 0) return null;
		return {
			Id: id,
			Name: this.booking?.OpportunityName || String(id),
			Code: this.booking?.OpportunityCode,
		};
	}

	/** Other information: plain text under iOS settings head when editing. */
	get showOtherInfo(): boolean {
		return this.isEdit && !!(this.audit?.Id || this.audit?.CreatedBy || this.audit?.ModifiedBy);
	}

	get canCancel(): boolean {
		return this.showCancelBooking;
	}

	/** Primary booking Id for approval actions (edit flow). */
	get primaryBookingId(): number {
		const id = Number(this.loadedBookingIds?.[0] || this.booking?.Id || 0);
		return Number.isFinite(id) && id > 0 ? id : 0;
	}

	get primaryBookingStatus(): string {
		const st = this.daySlotGroups?.[0]?.get('Status')?.value || this.booking?.Status || '';
		return canonicalizeHallBookingStatus(st) || String(st || '');
	}

	/** Hall names for one schedule row (confirm prompts + collapsed title). */
	private slotHallNames(g: FormGroup): string[] {
		const raw = this.slotRaw(g);
		const ids = (raw?.IDHalls || []).map(Number).filter((id) => Number.isFinite(id) && id > 0);
		return ids
			.map((id) => {
				const row = (this.hallList || []).find((h) => Number(h?.Id) === id);
				return String(row?.Name || '').trim();
			})
			.filter(Boolean);
	}

	/** Saved schedules in the popup (status + booking ids + halls) for group OR command rules. */
	private groupSlotRefs() {
		return this.daySlotGroups.map((g) => {
			const raw = this.slotRaw(g);
			return {
				status: canonicalizeHallBookingStatus(raw?.Status || g?.get('Status')?.value || ''),
				bookingIds: hallBookingIdsFromSlotMap(raw?.HallBookingIds || g?.get('HallBookingIds')?.value),
				hallNames: this.slotHallNames(g),
			};
		});
	}

	private get detailActionFlags() {
		return hallBookingGroupActionFlags({
			slots: this.groupSlotRefs(),
			canSubmit: !!this.pageConfig?.canSubmit,
			canApprove: !!this.pageConfig?.canApprove,
			canCancel: !!this.pageConfig?.canCancel,
			canDelete: !!this.pageConfig?.canDelete,
		});
	}

	/** actionConfirm value — hall names for the matching rows (not deal name). */
	private confirmLabel(action: 'submit' | 'approve' | 'disapprove' | 'cancel' | 'delete') {
		return hallBookingActionConfirmLabel(this.groupSlotRefs(), action, this.hall?.Name || this.booking?.HallName || 'Book schedule');
	}

	private approvalTargets(action: 'submit' | 'approve' | 'disapprove' | 'cancel' | 'delete') {
		const name = this.confirmLabel(action);
		return hallBookingIdsForGroupAction(this.groupSlotRefs(), action).map((Id) => ({ Id, Name: name }));
	}

	/** Footer mirrors toolbar Show* — any qualifying row in the group. */
	get showSubmitApproval(): boolean {
		return this.detailActionFlags.showSubmit;
	}

	get showApproveBooking(): boolean {
		return this.detailActionFlags.showApprove;
	}

	get showDisapproveBooking(): boolean {
		return this.detailActionFlags.showDisapprove;
	}

	/** Footer Cancel booking (header Cancel stays hidden). */
	get showCancelBooking(): boolean {
		return this.detailActionFlags.showCancel;
	}

	get showDeleteBooking(): boolean {
		return this.detailActionFlags.showDelete;
	}

	/**
	 * Sync pageConfig.Show* from group OR flags (mixed statuses in one popup).
	 * Do not use showCommandBySelectedRows — that intersects and would hide both Submit+Approve.
	 */
	private syncApprovalCommands() {
		const id = this.primaryBookingId;
		const status = this.primaryBookingStatus || 'Hold';
		this.item = id
			? {
					...(this.item || {}),
					Id: id,
					Status: status,
					Name: this.confirmLabel('submit') || this.hall?.Name || this.booking?.HallName || this.item?.Name,
				}
			: null;
		const flags = this.detailActionFlags;
		this.pageConfig.ShowSubmit = flags.showSubmit;
		this.pageConfig.ShowApprove = flags.showApprove;
		this.pageConfig.ShowDisapprove = flags.showDisapprove;
		// Driven by toolbarCommandRules.CRM_HallBooking (edit matrix freely).
		this.pageConfig.ShowDelete = flags.showDelete;
		this.pageConfig.ShowCancel = flags.showCancel;
	}

	/** Soft-delete (IsDeleted) when matrix ShowDelete — not Cancel API. */
	delete() {
		const targets = this.approvalTargets('delete');
		if (!this.showDeleteBooking || !targets.length || this.busy || this.submitAttempt) return;
		this.env
			.actionConfirm('delete', targets.length, this.confirmLabel('delete'), this.pageConfig.pageTitle, () => this.pageProvider.delete(targets))
			.then(() => {
				this.env.showMessage('DELETE_RESULT_SUCCESS', 'success');
				this.submitAttempt = false;
				this.bookingsMutated = true;
				this.closeModal({ saved: true, deleted: true });
			})
			.catch((err: any) => {
				if (err != 'User abort action') this.env.showMessage('DELETE_RESULT_FAIL', 'danger');
			});
	}

	submitForApproval() {
		const targets = this.approvalTargets('submit');
		if (!this.showSubmitApproval || !targets.length || this.busy || this.submitAttempt) return;
		this.env
			.actionConfirm('submit', targets.length, this.confirmLabel('submit'), this.pageConfig.pageTitle, () =>
				this.pageProvider.submitForApproval(targets, (this.pageProvider as any).apiPath)
			)
			.then(() => {
				this.env.showMessage('Submit successfully!', 'success');
				this.submitAttempt = false;
				this.closeModal({ saved: true });
			})
			.catch((err) => {
				if (err != 'User abort action') this.env.showMessage('Cannot submit, please try again', 'danger');
			});
	}

	approve() {
		const targets = this.approvalTargets('approve');
		if (!this.showApproveBooking || !targets.length || this.busy || this.submitAttempt) return;
		this.env
			.actionConfirm('approve', targets.length, this.confirmLabel('approve'), this.pageConfig.pageTitle, () =>
				this.pageProvider.approve(targets, (this.pageProvider as any).apiPath)
			)
			.then(() => {
				this.env.showMessage('Approved successfully!', 'success');
				this.submitAttempt = false;
				this.closeModal({ saved: true });
			})
			.catch((err) => {
				if (err != 'User abort action') this.env.showMessage('Cannot approve, please try again', 'danger');
			});
	}

	disapprove() {
		const targets = this.approvalTargets('disapprove');
		if (!this.showDisapproveBooking || !targets.length || this.busy || this.submitAttempt) return;
		this.env
			.actionConfirm('disapprove', targets.length, this.confirmLabel('disapprove'), this.pageConfig.pageTitle, () =>
				this.pageProvider.disapprove(targets, (this.pageProvider as any).apiPath)
			)
			.then(() => {
				this.env.showMessage('Disapprove successfully!', 'success');
				this.submitAttempt = false;
				this.closeModal({ saved: true });
			})
			.catch((err) => {
				if (err != 'User abort action') this.env.showMessage('Cannot disapprove, please try again', 'danger');
			});
	}

	/** Cancel API when matrix ShowCancel — nút Hủy. */
	cancel() {
		const ids = this.approvalTargets('cancel').map((t) => t.Id);
		if (!this.showCancelBooking || this.busy || !ids.length) return;
		return this.runCancelOnIds(ids);
	}

	get canSave(): boolean {
		return hallBookModalCanSave({
			busy: this.busy,
			readOnly: false,
			oppLocked: this.oppLocked,
			isEdit: this.isEdit,
			formDirty: !!this.formGroup?.dirty,
		});
	}

	/**
	 * Never lock the whole popup — one group can mix Confirmed + new Hold rows.
	 * Kept false so Add schedule / Save stay available; per-slot lock via applyFormEditability.
	 */
	get isReadOnlyForm(): boolean {
		return false;
	}

	/** One schedule row view-only when its own Status is not Hold/Unapproved. */
	isSlotReadOnly(g: FormGroup): boolean {
		const st = canonicalizeHallBookingStatus(g?.get('Status')?.value || g?.getRawValue()?.Status);
		return !isHallBookingScheduleEditable(st);
	}

	async ngOnInit() {
		this.pageConfig.canEdit = true;
		this.pageConfig.canSubmit = !!(this.pageConfigCanSubmit || this.pageConfig.canSubmit);
		this.pageConfig.canApprove = !!(this.pageConfigCanApprove || this.pageConfig.canApprove);
		this.pageConfig.canDelete = !!(this.pageConfigCanDelete || this.pageConfig.canDelete);
		// Modal does not use PageBase.loadAnItem — keep spinner off (default PageBase is true).
		this.pageConfig.showSpinner = false;
		try {
			await this.loadHalls();
			const b = this.booking || {};
			const h = this.hall || {};
			const oppIdSeed = Number(b.IDOpportunity || 0);
			if (oppIdSeed > 0) {
				let oppName = b.OpportunityName;
				let oppCode = b.OpportunityCode;
				if (!oppName) {
					try {
						const opp: any = await this.opportunityProvider.getAnItem(oppIdSeed);
						oppName = opp?.Name || String(oppIdSeed);
						oppCode = opp?.Code || oppCode;
					} catch {
						oppName = String(oppIdSeed);
					}
				}
				this._OppDataSource.selected = [{ Id: oppIdSeed, Name: oppName, Code: oppCode }];
				this.oppLocked = true;
				b.OpportunityName = oppName;
				b.OpportunityCode = oppCode;
			}
			this._OppDataSource.initSearch();
			this._ContactDataSource.initSearch();

			const hallId = b.IDHall || h.IDHall || h.Id || null;
			this.ensureHallOption(hallId, b.HallName || h.Name);

			try {
				this.statusList = (await this.env.getStatus(HALL_BOOKING_STATUS_PARENT)) || [];
			} catch {
				this.statusList = [];
			}
			this.statusOptions = HALL_BOOKING_EDITABLE_STATUSES.map((Code) => ({ Code, Name: Code }));
			const seedStatus = bookModalStatusValue(b.Status);
			if (seedStatus && !(HALL_BOOKING_EDITABLE_STATUSES as readonly string[]).includes(seedStatus)) {
				this.statusOptions = [...this.statusOptions, { Code: seedStatus, Name: seedStatus }];
			}

			this.formGroup.patchValue({
				IDOpportunity: b.IDOpportunity || null,
			});

			this.daySlots.clear();
			const oppId = Number(b.IDOpportunity || 0);
			if (oppId > 0) {
				await this.loadSlotsForOpportunity(oppId, b, hallId, seedStatus, { appendNewSlot: this.appendNewSlot });
			} else {
				this.seedEmptySlot(b, hallId, seedStatus, 0);
				this.expandedSlotIndexes = [0];
			}

			this.applyFormEditability();
			this.finishSlotLoadPristineState();
			this.syncApprovalCommands();
		} finally {
			this.pageConfig.showSpinner = false;
			this.cdr.detectChanges();
		}
		// Survive late control init that would otherwise flip dirty and unlock Save.
		queueMicrotask(() => {
			this.applyFormEditability();
			this.finishSlotLoadPristineState();
			this.syncApprovalCommands();
		});
	}

	/**
	 * Per-slot lock: Status always disabled; locked statuses disable the rest of that row.
	 * Popup root (Deal / Add schedule) stays enabled.
	 */
	private applyFormEditability() {
		this.formGroup.enable({ emitEvent: false });
		this.daySlotGroups.forEach((g) => {
			g.get('Status')?.disable({ emitEvent: false });
			const locked = this.isSlotReadOnly(g);
			Object.keys(g.controls || {}).forEach((key) => {
				if (key === 'Status' || key === 'HallBookingIds') return;
				const c = g.get(key);
				if (!c) return;
				if (locked) c.disable({ emitEvent: false });
				else c.enable({ emitEvent: false });
			});
		});
	}

	/** Existing rows stay pristine; appended create-slot must stay dirty so Save unlocks. */
	private finishSlotLoadPristineState() {
		this.markBookFormPristine();
		if (!this.appendNewSlot || !this.daySlots.length) return;
		const last = this.daySlotGroups[this.daySlotGroups.length - 1];
		last?.markAsDirty();
		this.daySlots.markAsDirty();
		this.formGroup.markAsDirty();
	}

	private markBookFormPristine() {
		this.formGroup?.markAsPristine();
		this.formGroup?.markAsUntouched();
		this.daySlotGroups.forEach((g) => {
			g.markAsPristine();
			g.markAsUntouched();
		});
		this.cdr.detectChanges();
	}

	private pickAuditRow(rows: any[], preferred: any): any {
		const prefId = Number(preferred?.Id || 0);
		if (prefId > 0) {
			const hit = (rows || []).find((r) => Number(r?.Id) === prefId);
			if (hit) return hit;
			if (preferred?.CreatedBy || preferred?.CreatedDate) return preferred;
		}
		return (rows || [])[0] || preferred || null;
	}

	private patchAuditFrom(row: any) {
		if (!row) {
			this.audit = null;
			return;
		}
		this.audit = {
			Id: row.Id || null,
			CreatedBy: row.CreatedBy || '',
			CreatedDate: row.CreatedDate || '',
			ModifiedBy: row.ModifiedBy || '',
			ModifiedDate: row.ModifiedDate || '',
		};
	}

	private async loadSlotsForOpportunity(oppId: number, preferredBooking: any, hallId: any, seedStatus: string, opts?: { appendNewSlot?: boolean }) {
		const appendNew = !!opts?.appendNewSlot;
		const rows = await this.loadOppBookings(oppId);
		const slots = groupOppBookingsIntoEventSlots(rows);
		this.loadedBookingIds = [];
		slots.forEach((s) => {
			Object.keys(s.hallBookingIds || {}).forEach((k) => {
				const bid = Number((s.hallBookingIds || {})[k]);
				if (Number.isFinite(bid) && bid > 0) this.loadedBookingIds.push(bid);
			});
		});
		this.loadedBookingIds = [...new Set(this.loadedBookingIds)];
		const groupFromRow = rows.map((r) => String(r?.BookingGroupCode || '').trim()).find((c) => !!c);
		this.sharedBookingGroupCode = groupFromRow || newBookingGroupCode(oppId);
		rows.forEach((r) => this.ensureHallOption(r?.IDHall, r?.HallName || r?.Name));
		this.patchAuditFrom(this.pickAuditRow(rows, preferredBooking));
		this.daySlots.clear();
		if (slots.length) {
			slots.forEach((s) => this.pushEventSlot(s));
		} else if (!appendNew) {
			this.seedEmptySlot(preferredBooking, hallId, seedStatus, oppId);
		}
		if (appendNew) {
			this.pushNewSlotFromContext(hallId, seedStatus || 'Hold');
		}
		this.expandedSlotIndexes = hallBookModalExpandedIndexes({
			slotCount: this.daySlots.length,
			appendNewSlot: appendNew,
			isEdit: this.isEdit,
		});
		this.syncApprovalCommands();
	}

	private resolveNewSlotRange(b?: any): { fromLocal: string; toLocal: string } {
		let fromLocal = toDateTimeLocalValue(b?.DateTimeFrom) || this.defaultFrom;
		let toLocal = toDateTimeLocalValue(b?.DateTimeTo) || this.defaultTo;
		if (!fromLocal) {
			const seed = new Date();
			seed.setHours(11, 0, 0, 0);
			fromLocal = toDateTimeLocalValue(seed);
		}
		if (!toLocal) {
			const end = parseDateTimeLocal(fromLocal) || new Date();
			end.setHours(end.getHours() + 4);
			toLocal = toDateTimeLocalValue(end);
		}
		return { fromLocal, toLocal };
	}

	/** Resolve IDHalls for a new slot: drag multi-hall → defaultHallIds; else single hall. */
	private resolveSeedHallIds(hallId: any): number[] {
		const fromInput = (this.defaultHallIds || []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
		if (fromInput.length) {
			fromInput.forEach((id) => this.ensureHallOption(id, null));
			return [...new Set(fromInput)];
		}
		const hid = Number(hallId || this.hall?.IDHall || this.hall?.Id || 0);
		if (Number.isFinite(hid) && hid > 0) {
			this.ensureHallOption(hid, this.hall?.Name);
			return [hid];
		}
		return [];
	}

	/** Append one Hold schedule from calendar/ledger click (does not clear existing rows). */
	private pushNewSlotFromContext(hallId: any, seedStatus: string) {
		const { fromLocal, toLocal } = this.resolveNewSlotRange();
		this.pushEventSlot({
			dateTimeFrom: fromLocal,
			dateTimeTo: toLocal,
			hallIds: this.resolveSeedHallIds(hallId),
			tables: null,
			guests: null,
			remark: '',
			status: seedStatus || 'Hold',
			holdExpiredAt: toDateTimeLocalValue(defaultHoldUntil()),
			hallBookingIds: {},
		});
	}

	private seedEmptySlot(b: any, hallId: any, seedStatus: string, oppId: number) {
		const { fromLocal, toLocal } = this.resolveNewSlotRange(b);
		this.daySlots.clear();
		this.pushEventSlot({
			dateTimeFrom: fromLocal,
			dateTimeTo: toLocal,
			hallIds: this.resolveSeedHallIds(hallId),
			tables: b?.Tables ?? null,
			guests: b?.Guests ?? null,
			remark: b?.Remark || '',
			status: seedStatus || 'Hold',
			holdExpiredAt: toDateTimeLocalValue(b?.HoldExpiredAt) || toDateTimeLocalValue(defaultHoldUntil()),
			hallBookingIds: {},
		});
		if (!this.sharedBookingGroupCode && oppId > 0) {
			this.sharedBookingGroupCode = newBookingGroupCode(oppId);
		}
		if (Number(b?.Id) > 0) this.patchAuditFrom(b);
	}

	setCreateSource(source: 'existing' | 'customer') {
		if (this.oppLocked) return;
		this.createSource = source;
		this.formGroup.patchValue({ IDOpportunity: null, _IDContact: null }, { emitEvent: false });
		this._OppDataSource.selected = [];
		this._ContactDataSource.selected = [];
		this.cdr.detectChanges();
	}

	async onExistingDealPicked() {
		const oppId = Number(this.formGroup.getRawValue()?.IDOpportunity || 0);
		if (!Number.isFinite(oppId) || oppId <= 0) return;
		const selected = this._OppDataSource?.selected?.[0];
		this.lockOpportunity({
			Id: oppId,
			Name: selected?.Name || this.booking?.OpportunityName || String(oppId),
			Code: selected?.Code || this.booking?.OpportunityCode,
		});
		const hallId = this.hall?.IDHall || this.hall?.Id || this.booking?.IDHall || null;
		await this.loadSlotsForOpportunity(oppId, this.booking || {}, hallId, bookModalStatusValue(this.booking?.Status) || 'Hold');
		this.syncApprovalCommands();
		this.cdr.detectChanges();
	}

	async onCustomerPicked() {
		const contactId = Number(this.formGroup.getRawValue()?._IDContact || 0);
		if (!Number.isFinite(contactId) || contactId <= 0 || this.busy) return;
		const contact = this._ContactDataSource?.selected?.[0];
		const name = String(contact?.Name || '').trim() || `Opportunity #${contactId}`;
		this.busy = true;
		try {
			const saved: any = await this.opportunityProvider.save(
				{
					Name: name,
					IDContact: contactId,
					IDBranch: this.env.selectedBranch,
				},
				true
			);
			const oppId = Number(saved?.Id || 0);
			if (!Number.isFinite(oppId) || oppId <= 0) {
				this.env.showMessage('Cannot save', 'danger');
				return;
			}
			this._OppDataSource.selected = [{ Id: oppId, Name: saved?.Name || name, Code: saved?.Code }];
			this.formGroup.patchValue({ IDOpportunity: oppId }, { emitEvent: false });
			this.lockOpportunity({ Id: oppId, Name: saved?.Name || name, Code: saved?.Code });
			const hallId = this.hall?.IDHall || this.hall?.Id || null;
			await this.loadSlotsForOpportunity(oppId, {}, hallId, 'Hold');
			this.syncApprovalCommands();
			this.env.showMessage('Saving completed!', 'success');
		} catch {
			this.env.showMessage('Cannot save', 'danger');
		} finally {
			this.busy = false;
			this.cdr.detectChanges();
		}
	}

	private lockOpportunity(opp: { Id: number; Name: string; Code?: string }) {
		this.oppLocked = true;
		this.createSource = 'none';
		this._OppDataSource.selected = [{ Id: opp.Id, Name: opp.Name, Code: opp.Code }];
		this.formGroup.patchValue({ IDOpportunity: opp.Id }, { emitEvent: false });
	}

	isSlotExpanded(index: number): boolean {
		return this.expandedSlotIndexes.includes(index);
	}

	toggleSlotExpanded(index: number) {
		this.expandedSlotIndexes = toggleExpandedSlotIndex(this.expandedSlotIndexes, index);
		this.cdr.detectChanges();
	}

	/** Disabled controls (locked Submitted/Confirmed) are omitted from `.value` — always use raw. */
	private slotRaw(g: FormGroup): any {
		return g?.getRawValue?.() || g?.value || {};
	}

	scheduleItemTitle(g: FormGroup): string {
		return hallScheduleItemTitle(this.slotHallNames(g));
	}

	scheduleItemWhen(g: FormGroup): string {
		const raw = this.slotRaw(g);
		return hallScheduleItemWhenLabel(raw?.DateTimeFrom, raw?.DateTimeTo);
	}

	scheduleItemStatus(g: FormGroup): string {
		const raw = this.slotRaw(g);
		return canonicalizeHallBookingStatus(g?.get('Status')?.value || raw?.Status || 'Hold');
	}

	scheduleItemStatusColor(g: FormGroup): string {
		return bookingStatusColor(this.scheduleItemStatus(g), this.statusList);
	}

	scheduleItemGuests(g: FormGroup): number | null {
		const n = Number(this.slotRaw(g)?.Guests);
		return Number.isFinite(n) && n > 0 ? n : null;
	}

	private async loadOppBookings(opportunityId: number): Promise<any[]> {
		try {
			const rows: any = await this.pageProvider.getByOpportunity({ IDOpportunity: opportunityId });
			return Array.isArray(rows) ? rows : rows?.data || [];
		} catch {
			try {
				const res: any = await this.pageProvider.read({ IDOpportunity: opportunityId, Take: 100 }, true);
				return (res?.data || []).map((row: any) => ({
					...row,
					HallName: row.HallName || row.Name,
					DateTimeFrom: row.DateTimeFrom || row.EventDate,
					DateTimeTo: row.DateTimeTo || row.EventDate,
				}));
			} catch {
				return [];
			}
		}
	}

	private newEventSlotGroup(slot: HallEventSlotInput = {}): FormGroup {
		const status = bookModalStatusValue(slot.status) || 'Hold';
		let from = toDateTimeLocalValue(slot.dateTimeFrom) || (slot.dateKey ? `${slot.dateKey}T${slot.timeFrom || '11:00'}` : '') || '';
		let to = toDateTimeLocalValue(slot.dateTimeTo) || (slot.dateKey ? `${slot.dateKey}T${slot.timeTo || '15:00'}` : '') || '';
		if (from) to = adjustEventSlotToAfterFrom(from, to, from);
		return this.formBuilder.group({
			DateTimeFrom: [from, Validators.required],
			DateTimeTo: [to, Validators.required],
			IDHalls: [slot.hallIds || [], (c) => (Array.isArray(c.value) && c.value.map(Number).some((id) => Number.isFinite(id) && id > 0) ? null : { required: true })],
			Tables: [slot.tables ?? null],
			Guests: [slot.guests ?? null],
			Remark: [slot.remark || ''],
			// Status view-only — change only via Submit / Approve / Disapprove / Cancel APIs.
			Status: [{ value: status, disabled: true }, Validators.required],
			HoldExpiredAt: [slot.holdExpiredAt || (status === 'Hold' ? toDateTimeLocalValue(defaultHoldUntil()) : ''), status === 'Hold' ? [Validators.required] : []],
			HallBookingIds: [slot.hallBookingIds || {}],
		});
	}

	private pushEventSlot(slot: HallEventSlotInput) {
		this.daySlots.push(this.newEventSlotGroup(slot));
	}

	addDaySlot(_dateKey = '', hallIds: number[] = []) {
		if (this.busy) return;
		const prev = this.daySlotGroups[this.daySlotGroups.length - 1];
		let nextFrom = '';
		let nextTo = '';
		const prevRaw = prev?.getRawValue?.() || prev?.value || {};
		if (prevRaw?.DateTimeFrom) {
			const pf = parseDateTimeLocal(prevRaw.DateTimeFrom);
			const pt = parseDateTimeLocal(prevRaw.DateTimeTo);
			if (pf) {
				const nf = new Date(pf.getTime());
				nf.setDate(nf.getDate() + 1);
				nextFrom = toDateTimeLocalValue(nf);
				if (pt) {
					const nt = new Date(pt.getTime());
					nt.setDate(nt.getDate() + 1);
					nextTo = toDateTimeLocalValue(nt);
				} else {
					const nt = new Date(nf.getTime());
					nt.setHours(nf.getHours() + 4);
					nextTo = toDateTimeLocalValue(nt);
				}
			}
		}
		if (!nextFrom) {
			const seed = new Date();
			seed.setHours(11, 0, 0, 0);
			nextFrom = toDateTimeLocalValue(seed);
			const end = new Date(seed.getTime());
			end.setHours(15, 0, 0, 0);
			nextTo = toDateTimeLocalValue(end);
		}
		const prevHalls = (hallIds?.length ? hallIds : prevRaw?.IDHalls || []).map(Number).filter((id) => Number.isFinite(id) && id > 0);
		this.pushEventSlot({
			dateTimeFrom: nextFrom,
			dateTimeTo: nextTo,
			hallIds: prevHalls,
			tables: prevRaw?.Tables ?? null,
			guests: prevRaw?.Guests ?? null,
			remark: '',
			status: 'Hold',
			holdExpiredAt: toDateTimeLocalValue(defaultHoldUntil()),
			hallBookingIds: {},
		});
		const newIndex = this.daySlots.length - 1;
		this.expandedSlotIndexes = [newIndex];
		this.applyFormEditability();
		this.daySlots.markAsDirty();
		this.formGroup.markAsDirty();
		this.cdr.detectChanges();
	}

	scheduleSavedBookingIds(g: FormGroup): number[] {
		return hallBookingIdsFromSlotMap(g?.get('HallBookingIds')?.value || g?.value?.HallBookingIds);
	}

	canRemoveDaySlot(g: FormGroup): boolean {
		const st = canonicalizeHallBookingStatus(g?.get('Status')?.value || g?.getRawValue()?.Status || this.primaryBookingStatus);
		return canRemoveHallBookSchedule({
			readOnly: this.isSlotReadOnly(g),
			slotCount: this.daySlots.length,
			savedBookingIds: this.scheduleSavedBookingIds(g),
			status: st,
		});
	}

	/** Remove one schedule row; saved Hold/Unapproved soft-delete (IsDeleted), not Cancel API. */
	async removeDaySlot(index: number) {
		if (this.busy) return;
		const g = this.daySlotGroups[index];
		if (!g || !this.canRemoveDaySlot(g)) return;
		const ids = this.scheduleSavedBookingIds(g);

		if (ids.length) {
			try {
				await this.env.showPrompt('Do you want to delete?', null, 'Delete');
			} catch {
				return;
			}
			this.busy = true;
			try {
				await this.pageProvider.delete(ids.map((Id) => ({ Id })));
				const drop = new Set(ids);
				this.loadedBookingIds = (this.loadedBookingIds || []).filter((id) => !drop.has(id));
				this.bookingsMutated = true;
				this.env.showMessage('DELETE_RESULT_SUCCESS', 'success');
			} catch (err: any) {
				const bodyErr = err?.error;
				this.env.showMessage(bodyErr?.Message || bodyErr?.message || err?.message || 'DELETE_RESULT_FAIL', 'danger');
				return;
			} finally {
				this.busy = false;
			}
		}

		if (this.daySlots.length <= 1) {
			const hallId = this.hall?.IDHall || this.hall?.Id || null;
			this.daySlots.clear();
			this.pushNewSlotFromContext(hallId, 'Hold');
			this.expandedSlotIndexes = [0];
		} else {
			this.daySlots.removeAt(index);
			this.expandedSlotIndexes = shiftExpandedSlotIndexesAfterRemove(this.expandedSlotIndexes, index);
			if (this.daySlots.length === 1 && !this.expandedSlotIndexes.length) this.expandedSlotIndexes = [0];
		}
		this.daySlots.markAsDirty();
		this.formGroup.markAsDirty();
		this.syncApprovalCommands();
		this.cdr.detectChanges();
	}

	onEventStatusChange(index: number) {
		const g = this.daySlotGroups[index];
		if (!g) return;
		const status = g.get('Status')?.value;
		const hold = g.get('HoldExpiredAt');
		if (status === 'Hold') {
			hold?.setValidators([Validators.required]);
			if (!hold?.value) hold?.setValue(toDateTimeLocalValue(defaultHoldUntil()));
		} else {
			hold?.clearValidators();
		}
		hold?.updateValueAndValidity({ emitEvent: false });
		this.syncApprovalCommands();
		this.cdr.detectChanges();
	}

	onEventFromFocus(index: number) {
		const v = this.daySlotGroups[index]?.get('DateTimeFrom')?.value;
		if (v) this.prevFromByIndex[index] = String(v);
	}

	/** Keep To after From when user moves the start (preserve prior duration). */
	onEventFromChange(index: number) {
		const g = this.daySlotGroups[index];
		if (!g) return;
		const fromCtrl = g.get('DateTimeFrom');
		const toCtrl = g.get('DateTimeTo');
		if (!fromCtrl || !toCtrl) return;
		const prevFrom = this.prevFromByIndex[index];
		const nextTo = adjustEventSlotToAfterFrom(fromCtrl.value, toCtrl.value, prevFrom);
		if (nextTo && nextTo !== toDateTimeLocalValue(toCtrl.value)) {
			toCtrl.setValue(nextTo, { emitEvent: false });
			toCtrl.markAsDirty();
		}
		if (fromCtrl.value) this.prevFromByIndex[index] = String(fromCtrl.value);
	}

	async openDeal() {
		const id = Number(this.formGroup.getRawValue()?.IDOpportunity || this.formGroup.value?.IDOpportunity);
		if (!Number.isFinite(id) || id <= 0) return;
		await this.closeModal();
		this.navCtrl.navigateForward('/deal/' + id);
	}

	/** Keep current booking hall visible even if not in the filtered options list. */
	private ensureHallOption(id: any, name?: string) {
		const n = Number(id);
		if (!Number.isFinite(n) || n <= 0) return;
		if (this.hallList.some((h) => Number(h.Id) === n)) return;
		this.hallList = [{ Id: n, Name: name || String(n), nodeType: 'hall' }, ...this.hallList];
	}

	async loadHalls() {
		if (this.hallOptions?.length) {
			this.hallList = [...this.hallOptions];
			return;
		}
		const q: any = { HallType: 'Hall', Take: 500, IsDisabled: false };
		if (this.branchQuery != null) q.IDBranch = this.branchQuery;
		try {
			const res: any = await this.hallProvider.read(q, true);
			const halls = res?.data || [];
			let lines: any[] = [];
			if (halls.length) {
				const lq: any = {
					HallType: 'Line',
					Take: 2000,
					IsDisabled: false,
					IDParent: JSON.stringify(halls.map((h) => h.Id)),
				};
				if (this.branchQuery != null) lq.IDBranch = this.branchQuery;
				try {
					const lineRes: any = await this.hallProvider.read(lq, true);
					lines = lineRes?.data || [];
				} catch {
					lines = [];
				}
			}
			this.hallList = bookableHallSelectOptions(halls, lines);
		} catch {
			this.hallList = [];
		}
	}

	async closeModal(data?: any) {
		const payload = data != null ? data : this.bookingsMutated ? { saved: true } : undefined;
		await this.modalController.dismiss(payload);
	}

	private async postBook(body: any): Promise<any> {
		return this.pageProvider.book(body);
	}

	private async postCancel(id: number): Promise<any> {
		return this.pageProvider.cancelBooking({ Id: id });
	}

	/** Cancel API for ids that match ShowCancel statuses in the toolbar matrix. */
	private async runCancelOnIds(ids: number[]) {
		const list = [...new Set((ids || []).map(Number).filter((id) => Number.isFinite(id) && id > 0))];
		if (this.busy || !list.length) return;
		const prompt = list.length === 1 ? 'Do you want to cancel this booking?' : 'Do you want to cancel the selected hall bookings?';
		try {
			await this.env.showPrompt(prompt, null, 'Cancel booking');
		} catch {
			return;
		}
		this.busy = true;
		try {
			for (const id of list) {
				const res: any = await this.postCancel(id);
				if (res && res.Success === false) {
					this.env.showMessage(res.Message || 'Cannot save', 'danger');
					return;
				}
			}
			this.bookingsMutated = true;
			this.env.showMessage('Canceled successfully!', 'success');
			this.closeModal({ saved: true, cancelled: true });
		} catch (err: any) {
			const bodyErr = err?.error;
			this.env.showMessage(bodyErr?.Message || bodyErr?.message || err?.message || 'Cannot save', 'danger');
		} finally {
			this.busy = false;
		}
	}

	private slotsFromForm(): HallEventSlotInput[] {
		// Book API needs full From/To window (overlap) — read raw values, not dirty-only GenCode put.
		const raw = this.formGroup.getRawValue();
		return (raw.DaySlots || []).map((s: any) => {
			const dateTimeFrom = toDateTimeLocalValue(s?.DateTimeFrom) || String(s?.DateTimeFrom || '').trim();
			let dateTimeTo = toDateTimeLocalValue(s?.DateTimeTo) || String(s?.DateTimeTo || '').trim();
			if (dateTimeFrom) {
				dateTimeTo = adjustEventSlotToAfterFrom(dateTimeFrom, dateTimeTo, dateTimeFrom);
			}
			return {
				dateTimeFrom,
				dateTimeTo,
				hallIds: s?.IDHalls || [],
				tables: s?.Tables === '' || s?.Tables == null ? null : Number(s.Tables),
				guests: s?.Guests === '' || s?.Guests == null ? null : Number(s.Guests),
				remark: s?.Remark || '',
				status: s?.Status,
				holdExpiredAt: toDateTimeLocalValue(s?.HoldExpiredAt) || s?.HoldExpiredAt || '',
				hallBookingIds: s?.HallBookingIds || {},
			};
		});
	}

	/** Dirty control names on one schedule FormGroup (Book DirtyFields). Status never patched via Book. */
	private slotDirtyKeys(g: FormGroup): string[] {
		const keys: string[] = [];
		(['DateTimeFrom', 'DateTimeTo', 'HoldExpiredAt', 'Tables', 'Guests', 'Remark', 'IDHalls'] as const).forEach((k) => {
			if (g.get(k)?.dirty) keys.push(k);
		});
		return keys;
	}

	async saveChange() {
		if (this.busy || !this.canSave) return;
		const raw = this.formGroup.getRawValue();
		const slots = this.slotsFromForm();
		const multiErrs = multiHallDayBookFormErrors({
			IDOpportunity: raw.IDOpportunity,
			slots,
		});
		if (multiErrs.length) {
			this.env.showMessage(multiErrs[0], 'warning');
			return;
		}
		const overlapErrs = scheduleHallOverlapErrors(slots);
		if (overlapErrs.length) {
			this.env.showMessage(overlapErrs[0], 'warning');
			return;
		}

		const oppId = Number(raw.IDOpportunity);
		const groupCode = this.sharedBookingGroupCode || newBookingGroupCode(oppId);
		const slotDirtyFlags = this.daySlotGroups.map((g) => !!g.dirty);
		const slotDirtyKeys = this.daySlotGroups.map((g) => this.slotDirtyKeys(g));
		// New schedule rows (no booking ids yet) always go even if Angular left them pristine.
		slots.forEach((s, i) => {
			const hasExisting = Object.values(s.hallBookingIds || {}).some((id) => Number(id) > 0);
			if (!hasExisting && (s.hallIds || []).length) {
				slotDirtyFlags[i] = true;
				if (!slotDirtyKeys[i]?.length) {
					slotDirtyKeys[i] = ['DateTimeFrom', 'DateTimeTo', 'HoldExpiredAt', 'Tables', 'Guests', 'Remark', 'IDHalls'];
				}
			}
		});

		const payload = buildHallBookBatchPayload({
			IDOpportunity: oppId,
			BookingGroupCode: groupCode,
			slots,
			slotDirtyFlags,
			slotDirtyKeys,
			loadedBookingIds: this.loadedBookingIds,
			isEdit: this.isEdit,
		});
		if (!payload) {
			this.env.showMessage('No changes', 'warning');
			return;
		}

		this.busy = true;
		try {
			const res: any = await this.postBook(payload);
			if (this.isBookFailure(res)) {
				this.env.showMessage(this.bookFailureMessage(res), 'danger');
				return;
			}
			this.bookingsMutated = true;
			this.env.showMessage('Saving completed!', 'success');
			this.closeModal({ saved: true, results: [res] });
		} catch (err: any) {
			const bodyErr = err?.error;
			const msg = this.bookFailureMessage(bodyErr) || bodyErr?.Message || bodyErr?.message || err?.message || 'Cannot save';
			this.env.showMessage(msg, 'danger');
		} finally {
			this.busy = false;
		}
	}

	private isBookFailure(res: any): boolean {
		if (!res) return false;
		if (res.Success === false) return true;
		if (Array.isArray(res.Conflicts) && res.Conflicts.length > 0) return true;
		return false;
	}

	private bookFailureMessage(res: any, fallback = 'Hall is not available for the selected time range.'): string {
		if (!res) return fallback;
		if (res.Message) return String(res.Message);
		if (res.message) return String(res.message);
		if (Array.isArray(res.Conflicts) && res.Conflicts.length) return fallback;
		if (Array.isArray(res.Errors) && res.Errors.length) return String(res.Errors[0]);
		return fallback;
	}
}
