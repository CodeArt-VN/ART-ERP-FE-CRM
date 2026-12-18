import { Component, HostBinding, HostListener, inject, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular/lazy';
import { TranslateService } from '@ngx-translate/core';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { lib } from 'src/app/services/static/global-functions';
import { CRM_HallProvider, CRM_OpportunityProvider, SYS_StatusProvider } from 'src/app/services/static/services.service';
import { CRM_HallBookingService } from '../.services/hall-booking.service';
import { centerOptions } from '../hall-detail/hall.util';
import { buildHallResourceTree, hallIdsWithLinesFrom } from './hall-booking-calendar.util';
import {
	emptyHallBookingFilter,
	filterBookingRows,
	filterLineRows,
	HallBookingFilterState,
	hideUnbookedHallsAndLines,
	isHallBookingFilterActive,
	leafIdsForHalls,
} from './hall-booking-filter.util';
import {
	buildCalV2Columns,
	buildCalV2Rows,
	calV2CollapsedIdsForExpandAll,
	calV2SlotColClass,
	flattenHallResourceRows,
	HallCalV2Column,
	HallCalV2Row,
	toggleCalV2CollapsedId,
} from './hall-booking-calendar-v2.util';
import {
	buildCalendarGridMatrix,
	buildGridSelectRect,
	buildLedgerGridMatrix,
	gridPointerFromElement,
	gridSelectHighlightKeys,
	gridSelectKey,
	HallGridCellRef,
	HallGridSelectMode,
	isDragArmed,
	openBookArgsFromGridSelect,
	refineGridSelectWindow,
	resolveGridDragCommit,
	shouldCapturePointerOnArm,
	armGridClickSuppress,
	consumeGridClickSuppressState,
	type GridClickSuppressState,
} from './hall-booking-grid-select.util';
import {
	buildLedgerHallColumns,
	buildLedgerRows,
	formatLedgerTotal,
	hallBookingModeFromQuery,
	HallBookingViewMode,
	HallLedgerCellBooking,
	HallLedgerColumn,
	HallLedgerRangeUnit,
	ledgerColumnsFromResourceTree,
	ledgerDayList,
	ledgerRangeBounds,
	toggleLedgerHighlightKey,
	fitHallBookingCalNameColWidth,
	HALL_BOOKING_CAL_NAME_COL_WIDTH_DEFAULT,
	mergeHallBookingQueryParams,
	nextHallBookingCalNameColWidth,
	rangeUnitFromFcView,
	readStoredHallBookingCalNameColWidth,
	readStoredHallBookingRangeUnit,
	readStoredHallBookingViewMode,
	shiftLedgerAnchor,
	toDateKey,
	writeStoredHallBookingCalNameColWidth,
	writeStoredHallBookingRangeUnit,
	writeStoredHallBookingViewMode,
} from './hall-booking-ledger.util';
import {
	bookableHallSelectOptions,
	bookingStatusColor,
	countPendingApprovalBookings,
	HALL_BOOKING_STATUS_PARENT,
	hallBookingViewFromQuery,
	parseDateTimeLocal,
	parseHallBookingDeepLinkDate,
	parseHallBookingDeepLinkFocus,
	pickVisibleFocusElement,
	scrollDeltaToCenter,
	hallBookingCreateSeedFromOpportunity,
	shouldAppendNewHallBookingSlot,
	toDateTimeLocalValue,
} from './hall-booking.util';
import { HallBookModalPage } from './hall-book-modal.page';
import { HallBookingFilterModalPage } from './hall-booking-filter-modal.page';
import { HallBookingListModalPage } from './hall-booking-list-modal.page';

@Component({
	selector: 'app-hall-booking',
	templateUrl: 'hall-booking.page.html',
	styleUrls: ['hall-booking.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class HallBookingPage extends PageBase {
	private translate = inject(TranslateService);
	private statusProvider = inject(SYS_StatusProvider);
	hallRows: any[] = [];
	lineRows: any[] = [];
	/** Full catalogue in branch scope — filter chip options (Floor/Kind) stay stable while search is active. */
	catalogueHallRows: any[] = [];
	catalogueLineRows: any[] = [];
	bookingRows: any[] = [];
	/** SYS_Status children of HallBookingStatus — Color drives calendar/ledger paint. */
	statusList: any[] = [];
	resourcesExpanded = true;
	hideUnbooked = false;
	filterState: HallBookingFilterState = emptyHallBookingFilter();
	private loadingRange = false;
	private pendingReload = false;
	private lastVisibleRangeKey = '';
	/** Prevent stacked HallBook modals from double-clicks. */
	private bookModalOpen = false;
	/** Deep-link from opportunity (?date=&booking=&idOpportunity=; optional ?view=&mode= from in-page sync). */
	private focusDate: Date | null = null;
	private focusBookingId: number | null = null;
	private focusOpportunityId: number | null = null;
	/** Theme `.blink` on focused booking for the first 2s after deep-link paint. */
	focusBlinkActive = false;
	private focusBlinkTimer: ReturnType<typeof setTimeout> | null = null;
	/** True once deep-link focus ids are set — loadedData runs blink/scroll after paint. */
	private deepLinkFocusPending = false;

	/** Calendar (halls×slots) / ledger (days×halls). Restored from localStorage unless ?mode= is set. */
	viewMode: HallBookingViewMode = readStoredHallBookingViewMode() || 'calendar';
	/** Day / Week / Month — restored from localStorage unless ?view= is set (in-page sync only). */
	rangeUnit: HallLedgerRangeUnit = readStoredHallBookingRangeUnit() || 'week';
	/** Calendar name-column width (px); CSS var + localStorage. */
	calNameColWidth = readStoredHallBookingCalNameColWidth() ?? HALL_BOOKING_CAL_NAME_COL_WIDTH_DEFAULT;
	private nameColResize: { pointerId: number; startX: number; startW: number; el: HTMLElement | null } | null = null;
	/** Document listeners so release outside the thin handle still ends the drag. */
	private readonly onDocNameColResizeMove = (ev: PointerEvent) => this.onCalNameColResizeMove(ev);
	private readonly onDocNameColResizeEnd = (ev: PointerEvent) => this.onCalNameColResizeEnd(ev);
	anchorDate: Date = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
	ledgerColumns: HallLedgerColumn[] = [];
	ledgerRows: any[] = [];
	/** Calendar mode: halls × day/hour slots (datatable). */
	calV2Columns: HallCalV2Column[] = [];
	calV2Rows: HallCalV2Row[] = [];
	/** Parent resource ids whose children are hidden (expand/collapse). */
	calV2CollapsedIds: string[] = [];
	private calV2CollapsedSet = new Set<string>();
	/** Last resource tree for expand-all / rebuild without re-query. */
	private lastResourceTree: any[] = [];
	/** Click Date cell to toggle row highlight (datatable `.selected` look). */
	highlightedLedgerDateKey: string | null = null;
	isOpenPickDate = false;
	pickDateEvent?: Event;

	@HostBinding('class.hall-cal-v2-resizing')
	get isCalNameColResizing(): boolean {
		return !!this.nameColResize;
	}

	/** Grid drag-select highlight keys (`row:col`). */
	gridSelectKeys = new Set<string>();
	gridBlockedKeys = new Set<string>();
	private gridDrag: {
		mode: HallGridSelectMode;
		pointerId: number;
		startX: number;
		startY: number;
		armed: boolean;
		anchor: { rowIndex: number; colIndex: number };
		focus: { rowIndex: number; colIndex: number };
		matrix: (HallGridCellRef | null)[][];
		captureEl: Element | null;
	} | null = null;
	/**
	 * One-shot suppress for the synthetic click after a drag commit.
	 * Cleared by consume on click, or by scheduled macrotask if click never arrives
	 * (setPointerCapture / lost click must not leave this stuck).
	 */
	private gridClickSuppress: GridClickSuppressState = { active: false };

	get filterActive(): boolean {
		return isHallBookingFilterActive(this.filterState);
	}

	get rangeUnitLabel(): string {
		if (this.rangeUnit === 'day') return 'Day';
		if (this.rangeUnit === 'month') return 'Month';
		return 'Week';
	}

	/** Icon cycles with Day → Week → Month on each tap. */
	get rangeUnitIcon(): string {
		if (this.rangeUnit === 'day') return 'today-outline';
		if (this.rangeUnit === 'month') return 'calendar-number-outline';
		return 'calendar-outline';
	}

	get pickDateValue(): string {
		return toDateKey(this.anchorDate);
	}


	constructor(
		public pageProvider: CRM_HallBookingService,
		public hallProvider: CRM_HallProvider,
		public opportunityProvider: CRM_OpportunityProvider,
		public modalController: ModalController,
		public popoverCtrl: PopoverController,
		public alertCtrl: AlertController,
		public loadingController: LoadingController,
		public env: EnvService,
		public navCtrl: NavController,
		public location: Location,
		public route: ActivatedRoute
	) {
		super();
		// ShowAdd stays true — toolbar built-in + opens book modal via add().
		this.pageConfig.ShowDelete = false;
		this.pageConfig.ShowArchive = false;
		this.pageConfig.ShowSearch = false;
		this.pageConfig.isShowFeature = false;
		this.pageConfig.ShowFeature = false;
		this.pageConfig.isFeatureAsMain = false;
	}

	/** Toolbar Add → book modal (not navigate to detail/0). */
	add() {
		this.openBook();
	}

	/**
	 * Branch filter for API: current branch + descendants.
	 * `selectedBranchAndChildren` is GenCode Query JSON (`[id,…]`); strip nulls so BE parse matches list APIs.
	 */
	get branchQuery(): any {
		const kids = this.env.selectedBranchAndChildren;
		if (kids == null || kids === '') return this.env.selectedBranch || null;
		if (Array.isArray(kids)) {
			const ids = kids.map(Number).filter((n) => Number.isFinite(n) && n > 0);
			return ids.length ? JSON.stringify(ids) : this.env.selectedBranch || null;
		}
		if (typeof kids === 'string') {
			const cleaned = kids
				.replace(/\[|\]/g, '')
				.split(',')
				.map((s) => Number(String(s).trim()))
				.filter((n) => Number.isFinite(n) && n > 0);
			return cleaned.length ? JSON.stringify(cleaned) : this.env.selectedBranch || null;
		}
		return this.env.selectedBranch || null;
	}

	private parseBranchScopeIds(): number[] {
		const kids = this.env.selectedBranchAndChildren;
		if (Array.isArray(kids)) return kids.map(Number).filter((n) => Number.isFinite(n));
		if (typeof kids === 'string' && kids.trim()) {
			try {
				const parsed = JSON.parse(kids);
				if (Array.isArray(parsed)) return parsed.map(Number).filter((n) => Number.isFinite(n));
			} catch {
				/* ignore */
			}
		}
		return this.env.selectedBranch ? [Number(this.env.selectedBranch)] : [];
	}

	/** Live ?view= / ?mode= (hash soft-nav) — preLoadData already applied the first snapshot. */
	private queryParamSub?: Subscription;
	private skipNextQueryParamApply = true;

	/**
	 * Lookups + catalogue + deep-link window (date / optional view·mode / focus ids for event class).
	 * Blink + scroll wait for loadedData after bookings paint.
	 */
	preLoadData(event?: any): void {
		this.applyDeepLinkWindow(this.route.snapshot.queryParamMap);
		this.ensureLiveQueryParamSync();
		Promise.all([this.ensureBookingStatusList(), this.loadHallResources()])
			.then(() => super.preLoadData(event))
			.catch(() => super.preLoadData(event));
	}

	/** Re-apply Day/Week/Month + calendar/ledger/v2 when URL query changes without remount. */
	private ensureLiveQueryParamSync() {
		if (this.queryParamSub) return;
		this.skipNextQueryParamApply = true;
		this.queryParamSub = this.route.queryParamMap.subscribe((qp) => {
			if (this.skipNextQueryParamApply) {
				this.skipNextQueryParamApply = false;
				return;
			}
			this.applyLiveHallBookingQuery(qp);
		});
	}

	/**
	 * Soft URL changes (`?view=day` / `?mode=…`) while the page stays mounted.
	 * Does not rewrite the query (already on the URL); reloads when range/mode actually change.
	 */
	private applyLiveHallBookingQuery(qp: { get: (name: string) => string | null }) {
		let needReload = false;
		const view = hallBookingViewFromQuery(qp?.get?.('view'));
		if (view) {
			const unit = rangeUnitFromFcView(view);
			if (unit !== this.rangeUnit) {
				this.rangeUnit = unit;
				writeStoredHallBookingRangeUnit(unit);
				needReload = true;
			}
		}
		const mode = hallBookingModeFromQuery(qp?.get?.('mode'));
		let modeChanged = false;
		if (mode && mode !== this.viewMode) {
			this.viewMode = mode;
			writeStoredHallBookingViewMode(mode);
			modeChanged = true;
		}
		/* Legacy ?mode=calendar-v2 in URL → rewrite to calendar. */
		if (String(qp?.get?.('mode') || '').toLowerCase().match(/^(calendar-v2|calendarv2|cal-v2)$/)) {
			this.syncHallBookingQuery({ mode: 'calendar' });
		}
		if (needReload) {
			this.lastVisibleRangeKey = '';
			this.reloadEventsForVisibleRange();
			return;
		}
		if (modeChanged) {
			const { resources, bookings } = this.applyResourceTree(this.bookingRows);
			this.lastResourceTree = resources || [];
			if (this.viewMode === 'ledger') this.refreshLedgerView(bookings, resources);
			else this.refreshCalV2View(bookings, resources);
		}
	}

	ionViewWillLeave() {
		this.endCalNameColResize(true);
		if (this.focusBlinkTimer) {
			clearTimeout(this.focusBlinkTimer);
			this.focusBlinkTimer = null;
		}
		this.focusBlinkActive = false;
		this.queryParamSub?.unsubscribe();
		this.queryParamSub = undefined;
		super.ionViewWillLeave();
	}

	/**
	 * Load Color tokens from SYS_Status (HallBookingStatus children).
	 * Always refresh from API — cached SYS_Status can keep an old Confirmed=danger seed.
	 */
	private async ensureBookingStatusList(): Promise<void> {
		try {
			const res: any = await this.statusProvider.read({ Take: 10000 }, true);
			const data = res?.data || (Array.isArray(res) ? res : []);
			if (data?.length) {
				(this.env as any).pv.statusList = data;
				await this.env.storage.set('SYS_Status', data, { enable: true, timeToLive: 365 * 24 * 60 }, 'auto', null);
			}
		} catch {
			/* fall through to whatever is already cached */
		}
		this.statusList = (await this.env.getStatus(HALL_BOOKING_STATUS_PARENT)) || [];
	}

	/** Resolver: booking Status → Ionic color token from SYS_Status.Color */
	private statusColor = (status: string) => bookingStatusColor(status, this.statusList);

	/**
	 * Apply deep-link params before loadData: date (query window), optional view/mode (session UI only),
	 * and booking/opp ids (needed when building event className). Does not write localStorage.
	 */
	private applyDeepLinkWindow(qp: { get: (name: string) => string | null }) {
		const d = parseHallBookingDeepLinkDate(qp?.get?.('date'));
		if (d) {
			this.focusDate = d;
			this.anchorDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
		}
		const view = hallBookingViewFromQuery(qp?.get?.('view'));
		if (view) this.rangeUnit = rangeUnitFromFcView(view);
		const mode = hallBookingModeFromQuery(qp?.get?.('mode'));
		if (mode) this.viewMode = mode;
		/* Normalize legacy calendar-v2 → calendar in the address bar. */
		const rawMode = String(qp?.get?.('mode') || '').toLowerCase();
		if (rawMode === 'calendar-v2' || rawMode === 'calendarv2' || rawMode === 'cal-v2') {
			this.syncHallBookingQuery({ mode: 'calendar' });
		}
		const { bookingId, opportunityId } = parseHallBookingDeepLinkFocus(qp);
		this.focusBookingId = bookingId;
		this.focusOpportunityId = opportunityId;
		this.deepLinkFocusPending = !!(bookingId || opportunityId);
	}

	/** Start/restart 2s countdown to drop theme `.blink` after focused events are painted. */
	private beginFocusBlinkCountdown() {
		if (!this.focusBlinkActive) return;
		if (this.focusBlinkTimer) clearTimeout(this.focusBlinkTimer);
		this.focusBlinkTimer = setTimeout(() => {
			this.focusBlinkActive = false;
			this.focusBlinkTimer = null;
		}, 2000);
	}

	/** Range-scoped bookings only — hall catalogue loaded in preLoadData. */
	async loadData(event?: any) {
		this.pageConfig.showSpinner = true;
		try {
			await this.reloadEventsForVisibleRange();
		} finally {
			this.pageConfig.showSpinner = false;
			this.loadedData(event);
		}
	}

	/** After bookings paint: blink + scroll focused chip; calendar remount sync. */
	loadedData(event?: any) {
		if (this.deepLinkFocusPending) {
			this.focusBlinkActive = true;
			this.deepLinkFocusPending = false;
		}
		if (this.focusBookingId || this.focusOpportunityId) {
			this.scrollFocusEventIntoView();
			this.beginFocusBlinkCountdown();
		}
		super.loadedData(event);
	}

	isCalV2Collapsed(id: string): boolean {
		return this.calV2CollapsedSet.has(String(id || ''));
	}

	/** After deep-link: center the highlighted booking (calendar + ledger). Retries until laid out. */
	private scrollFocusEventIntoView(attempt = 0) {
		if (!this.focusBookingId && !this.focusOpportunityId) return;
		const delay = attempt === 0 ? 160 : 100;
		setTimeout(() => {
			const el = pickVisibleFocusElement(document.querySelectorAll('.hall-ledger-event.hall-event-focus'));
			if (!el) {
				if (attempt < 10) this.scrollFocusEventIntoView(attempt + 1);
				return;
			}
			el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
			this.centerFocusInScrollParents(el);
		}, delay);
	}

	/** Nudge overflow parents (FC scroller, app-data-table, ion-content) so the chip is mid-viewport. */
	private centerFocusInScrollParents(el: HTMLElement) {
		let node: HTMLElement | null = el.parentElement;
		while (node && node !== document.body) {
			if (node.tagName === 'ION-CONTENT') {
				const content = node as HTMLElement & { getScrollElement?: () => Promise<HTMLElement> };
				content.getScrollElement?.()?.then?.((scrollEl) => {
					if (!scrollEl) return;
					const d = scrollDeltaToCenter(el.getBoundingClientRect(), scrollEl.getBoundingClientRect());
					scrollEl.scrollBy({ top: d.y, left: d.x, behavior: 'smooth' });
				});
			} else {
				const style = getComputedStyle(node);
				const canX = (style.overflowX === 'auto' || style.overflowX === 'scroll') && node.scrollWidth > node.clientWidth + 1;
				const canY = (style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1;
				if (canX || canY) {
					const d = scrollDeltaToCenter(el.getBoundingClientRect(), node.getBoundingClientRect());
					if (canX) node.scrollLeft += d.x;
					if (canY) node.scrollTop += d.y;
				}
			}
			node = node.parentElement;
		}
	}

	/** Visible hall scope: Centers ∩ page branch, else page selectedBranchAndChildren. */
	private effectiveBranchQuery(): any {
		const centers = (this.filterState.IDBranches || []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
		if (centers.length) return JSON.stringify(centers);
		return this.branchQuery;
	}

	/**
	 * Calendar query: Center/Floor/Kind clip halls; Keyword/Status clip bookings only.
	 */
	private calendarFilterQuery(): Record<string, any> {
		const f = this.filterState || emptyHallBookingFilter();
		const q: Record<string, any> = {};
		const kw = (f.Keyword || '').trim();
		if (kw) q.Keyword = kw;
		if (f.IDBranches?.length) q.IDBranches = JSON.stringify(f.IDBranches.map(Number));
		if (f.Floors?.length) q.Floors = JSON.stringify(f.Floors.map(String));
		if (f.HallKinds?.length) q.HallKinds = JSON.stringify(f.HallKinds.map(String));
		if (f.Statuses?.length) q.Statuses = JSON.stringify(f.Statuses.map(String));
		const branch = this.effectiveBranchQuery();
		if (branch != null) q.IDBranch = branch;
		return q;
	}

	/**
	 * Load halls. Center/Floor/Kind shrink visible rows; catalogue* stays full for filter chips.
	 * Keyword must not drop empty halls (handled on Calendar bookings only).
	 */
	async loadHallResources() {
		const branch = this.effectiveBranchQuery();
		const hq: any = { HallType: 'Hall', Take: 500, IsDisabled: false };
		if (branch != null) hq.IDBranch = branch;
		const f = this.filterState || emptyHallBookingFilter();
		if (f.Floors?.length) hq.Floor_in = JSON.stringify(f.Floors.map(String));
		if (f.HallKinds?.length) hq.HallKind_in = JSON.stringify(f.HallKinds.map(String));

		const hallRes: any = await this.hallProvider.read(hq, true);
		this.hallRows = hallRes?.data || [];
		if (!this.filterActive) this.catalogueHallRows = this.hallRows;

		this.lineRows = [];
		if (this.hallRows.length) {
			const lq: any = {
				HallType: 'Line',
				Take: 2000,
				IsDisabled: false,
				IDParent: JSON.stringify(this.hallRows.map((h) => h.Id)),
			};
			if (branch != null) lq.IDBranch = branch;
			try {
				const lineRes: any = await this.hallProvider.read(lq, true);
				this.lineRows = lineRes?.data || [];
			} catch {
				this.lineRows = [];
			}
		}
		if (!this.filterActive) this.catalogueLineRows = this.lineRows;

		this.applyResourceTree(this.bookingRows);
	}

	private branchMeta(): { Id: number; Name?: string }[] {
		const centers = centerOptions(this.env.branchList);
		const source = this.catalogueHallRows.length ? this.catalogueHallRows : this.hallRows;
		const ids = new Set((source || []).map((h) => Number(h.IDBranch)).filter(Boolean));
		if (ids.size) return centers.filter((c) => ids.has(Number(c.Id)));
		const kids = this.parseBranchScopeIds();
		if (kids.length) return centers.filter((c) => kids.includes(Number(c.Id)));
		const id = this.env.selectedBranch;
		const hit = centers.find((c) => c.Id == id) || (this.env.branchList || []).find((b) => b?.Id == id);
		return hit ? [{ Id: hit.Id, Name: hit.Name }] : centers;
	}

	/**
	 * Tree from rows already filtered by API (Keyword/Center/Floor/Kind/Status).
	 * Client only applies hide-unbooked + leaf id safety for events.
	 */
	private resolveVisible(bookings: any[]): { halls: any[]; lines: any[]; bookings: any[]; hallIdsWithLines: Set<number> } {
		let halls = this.hallRows || [];
		let lines = filterLineRows(this.lineRows || [], halls);
		const leafIds = leafIdsForHalls(halls, lines);
		let visibleBookings = filterBookingRows(bookings || [], leafIds);
		if (this.hideUnbooked) {
			const trimmed = hideUnbookedHallsAndLines(halls, lines, visibleBookings);
			halls = trimmed.halls;
			lines = trimmed.lines;
		}
		return { halls, lines, bookings: visibleBookings, hallIdsWithLines: hallIdsWithLinesFrom(halls, lines) };
	}

	private applyResourceTree(bookings: any[]): { resources: any[]; bookings: any[]; hallIdsWithLines: Set<number> } {
		const visible = this.resolveVisible(bookings);
		const floorWord = this.translate.instant('Floor') || 'Floor';
		const resources = buildHallResourceTree({
			halls: visible.halls,
			lines: visible.lines,
			branches: this.branchMeta(),
			bookings: visible.bookings,
			floorLabel: (f) => (f ? `${floorWord} ${f}` : floorWord),
		});
		return { resources, bookings: visible.bookings, hallIdsWithLines: visible.hallIdsWithLines };
	}

	/** Rebuild ledger + calendar datatables from the same resource tree + bookings. */
	private refreshCalendarView() {
		const { resources, bookings } = this.applyResourceTree(this.bookingRows);
		this.lastResourceTree = resources || [];
		this.refreshLedgerView(bookings, resources);
		this.refreshCalV2View(bookings, resources);
	}

	/** Rebuild Calendar v2 datatable (halls × day/hour) from the same tree + bookings. */
	private refreshCalV2View(bookings?: any[], resources?: any[]) {
		const tree = resources?.length ? resources : this.lastResourceTree;
		const visible = this.resolveVisible(bookings ?? this.bookingRows);
		const liveTree =
			tree?.length
				? tree
				: buildHallResourceTree({
						halls: visible.halls,
						lines: visible.lines,
						branches: this.branchMeta(),
						bookings: visible.bookings,
						floorLabel: (f) => {
							const floorWord = this.translate.instant('Floor') || 'Floor';
							return f ? `${floorWord} ${f}` : floorWord;
						},
					});
		this.lastResourceTree = liveTree || [];
		this.calV2Columns = buildCalV2Columns(this.anchorDate, this.rangeUnit, 1);
		const flat = flattenHallResourceRows(this.lastResourceTree, this.calV2CollapsedIds);
		this.calV2Rows = buildCalV2Rows(flat, this.calV2Columns, visible.bookings, this.statusColor, {
			bookingId: this.focusBookingId,
			opportunityId: this.focusOpportunityId,
		});
		if (this.viewMode === 'calendar') {
			this.scrollFocusEventIntoView();
			this.beginFocusBlinkCountdown();
		}
	}

	/** Toggle highlight for one ledger day row (Date sticky cell). */
	toggleLedgerDateHighlight(row: any, ev?: Event) {
		ev?.stopPropagation?.();
		if (!row || row.isSubtotal) return;
		this.highlightedLedgerDateKey = toggleLedgerHighlightKey(this.highlightedLedgerDateKey, row.Id || row.Date);
	}

	/** Rebuild ledger datatable columns/rows from the same visible halls + bookings. */
	private refreshLedgerView(bookings?: any[], resources?: any[]) {
		const visible = this.resolveVisible(bookings ?? this.bookingRows);
		// Prefer live calendar tree; else rebuild Branch → Floor → Sort → Line.
		this.ledgerColumns = resources?.length ? ledgerColumnsFromResourceTree(resources) : buildLedgerHallColumns(visible.halls, visible.lines, this.branchMeta());
		// Same Day/Week/Month window as calendar (shared rangeUnit + anchorDate).
		const { from, to } = ledgerRangeBounds(this.anchorDate, this.rangeUnit, 1);
		const days = ledgerDayList(from, to);
		this.ledgerRows = buildLedgerRows(days, this.ledgerColumns, visible.bookings, this.statusColor, {
			bookingId: this.focusBookingId,
			opportunityId: this.focusOpportunityId,
		});
		if (this.viewMode === 'ledger') {
			this.scrollFocusEventIntoView();
			this.beginFocusBlinkCountdown();
		}
	}

	private availableFloors(): { Code: string; Name: string }[] {
		const floorWord = this.translate.instant('Floor') || 'Floor';
		const set = new Set<string>();
		(this.catalogueHallRows.length ? this.catalogueHallRows : this.hallRows || []).forEach((h) => {
			const f = String(h.Floor ?? '').trim();
			if (f) set.add(f);
		});
		return Array.from(set)
			.sort()
			.map((f) => ({ Code: f, Name: `${floorWord} ${f}` }));
	}

	private availableKinds(): { Code: string; Name: string }[] {
		const set = new Set<string>();
		(this.catalogueHallRows.length ? this.catalogueHallRows : this.hallRows || []).forEach((h) => {
			const k = String(h.HallKind || '').trim();
			if (k) set.add(k);
		});
		return Array.from(set)
			.sort()
			.map((c) => ({ Code: c, Name: this.translate.instant(c) || c }));
	}

	/** Calendar API with datatable-style filters; syncs hall rows from response Halls when searching. */
	private async fetchCalendarBookings(baseQ: any): Promise<any[]> {
		const q: any = { ...baseQ, ...this.calendarFilterQuery() };
		const res: any = await this.pageProvider.getCalendar(q);
		this.syncHallsFromCalendar(res);
		return res?.ActiveBookings || [];
	}

	/**
	 * Hall rows already set by loadHallResources (Center/Floor/Kind).
	 * Do not shrink further by Keyword — empty halls stay visible.
	 */
	private syncHallsFromCalendar(_res?: any) {
		/* no-op */
	}

	/** Clear grid then reload halls + calendar from API (datatable search pattern). */
	private async applyFiltersFromApi() {
		this.bookingRows = [];
		this.calV2Rows = [];
		this.ledgerRows = [];
		this.pageConfig.showSpinner = true;
		try {
			await this.loadHallResources();
			await this.reloadEventsForVisibleRange();
		} finally {
			this.pageConfig.showSpinner = false;
		}
	}

	/** Shared Day/Week/Month window from anchorDate — same for calendar and ledger. */
	private visibleRange(): { from: Date; to: Date } {
		return ledgerRangeBounds(this.anchorDate, this.rangeUnit, 1);
	}

	async reloadEventsForVisibleRange() {
		// datesSet + loadData often overlap; never drop the later request.
		if (this.loadingRange) {
			this.pendingReload = true;
			return;
		}
		this.loadingRange = true;
		this.pendingReload = false;
		try {
			const { from, to } = this.visibleRange();
			const baseQ: any = {
				DateTimeFrom: toDateTimeLocalValue(from),
				DateTimeTo: toDateTimeLocalValue(to),
			};
			this.bookingRows = await this.fetchCalendarBookings(baseQ);
			this.refreshCalendarView();
		} catch {
			this.bookingRows = [];
			this.refreshCalendarView();
		} finally {
			this.loadingRange = false;
			if (this.pendingReload) {
				this.pendingReload = false;
				await this.reloadEventsForVisibleRange();
			}
		}
	}

	toggleHideUnbooked() {
		this.hideUnbooked = !this.hideUnbooked;
		this.refreshCalendarView();
	}

	async openFilter() {
		const modal = await this.modalController.create({
			component: HallBookingFilterModalPage,
			cssClass: 'form-1column',
			breakpoints: [0, 0.5, 0.75, 1],
			initialBreakpoint: 0.5,
			handleBehavior: 'cycle',
			expandToScroll: false,
			componentProps: {
				filter: {
					Keyword: this.filterState.Keyword,
					IDBranches: [...(this.filterState.IDBranches || [])],
					Floors: [...(this.filterState.Floors || [])],
					HallKinds: [...(this.filterState.HallKinds || [])],
					Statuses: [...(this.filterState.Statuses || [])],
				},
				centers: this.branchMeta(),
				floors: this.availableFloors(),
				kinds: this.availableKinds(),
				statuses: (this.statusList?.length
					? this.statusList.filter((s) => ['Hold', 'Submitted', 'Unapproved', 'Confirmed', 'Canceled'].includes(String(s.Code)))
					: [
							{ Code: 'Hold', Name: 'Hold', Color: 'warning' },
							{ Code: 'Submitted', Name: 'Submitted', Color: 'primary' },
							{ Code: 'Unapproved', Name: 'Unapproved', Color: 'warning' },
							{ Code: 'Confirmed', Name: 'Confirmed', Color: 'success' },
							{ Code: 'Canceled', Name: 'Canceled', Color: 'medium' },
						]
				).map((s) => ({
					Code: s.Code,
					Name: this.translate.instant(s.Name || s.Code) || s.Name || s.Code,
					Color: s.Color,
				})),
			},
		});
		await modal.present();
		const { data, role } = await modal.onWillDismiss();
		if (role === 'apply' && data) {
			this.filterState = data;
			await this.applyFiltersFromApi();
		}
	}

	openPickDate(ev: Event) {
		this.pickDateEvent = ev;
		this.isOpenPickDate = true;
	}

	onPickDate(ev: CustomEvent) {
		const value = ev?.detail?.value;
		this.isOpenPickDate = false;
		if (!value) return;
		const d = value instanceof Date ? value : new Date(value);
		if (Number.isNaN(d.getTime())) return;
		this.gotoAnchorDate(new Date(d.getFullYear(), d.getMonth(), d.getDate()));
	}

	goToday() {
		this.isOpenPickDate = false;
		const now = new Date();
		this.gotoAnchorDate(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
	}

	gotoAnchorDate(d: Date) {
		this.anchorDate = d;
		this.lastVisibleRangeKey = '';
		this.reloadEventsForVisibleRange();
	}

	fcPrev() {
		this.anchorDate = shiftLedgerAnchor(this.anchorDate, this.rangeUnit, -1);
		this.lastVisibleRangeKey = '';
		this.reloadEventsForVisibleRange();
	}

	fcNext() {
		this.anchorDate = shiftLedgerAnchor(this.anchorDate, this.rangeUnit, 1);
		this.lastVisibleRangeKey = '';
		this.reloadEventsForVisibleRange();
	}

	/** Day → Week → Month → Day (icon-only, no popup). Shared by calendar and ledger. */
	cycleRangeUnit() {
		const next: HallLedgerRangeUnit = this.rangeUnit === 'day' ? 'week' : this.rangeUnit === 'week' ? 'month' : 'day';
		this.setRangeUnit(next);
	}

	setRangeUnit(unit: HallLedgerRangeUnit) {
		if (this.rangeUnit === unit) return;
		this.rangeUnit = unit;
		writeStoredHallBookingRangeUnit(unit);
		this.syncHallBookingQuery({ view: unit });
		this.lastVisibleRangeKey = '';
		this.reloadEventsForVisibleRange();
	}

	/**
	 * Keep ?view= / ?mode= in sync with the UI so F5 preserves the user's range after in-page changes.
	 * Read from location.path() — not route.snapshot — because replaceState does not update the snapshot.
	 */
	private syncHallBookingQuery(patch: { view?: HallLedgerRangeUnit | null; mode?: HallBookingViewMode | null }) {
		const pathWithQuery = this.location.path() || '';
		const qIdx = pathWithQuery.indexOf('?');
		const path = (qIdx >= 0 ? pathWithQuery.slice(0, qIdx) : pathWithQuery) || '/hall-booking';
		const current: Record<string, string> = {};
		if (qIdx >= 0) {
			new URLSearchParams(pathWithQuery.slice(qIdx + 1)).forEach((v, k) => {
				current[k] = v;
			});
		}
		const merged = mergeHallBookingQueryParams(current, patch);
		const q = new URLSearchParams(merged).toString();
		this.location.replaceState(q ? `${path}?${q}` : path);
	}

	/** Switch calendar ↔ ledger keeping the same anchorDate + Day/Week/Month window. */
	onViewModeChange(ev: CustomEvent) {
		const mode = ev?.detail?.value as HallBookingViewMode;
		if (mode !== 'calendar' && mode !== 'ledger') return;
		if (mode === this.viewMode) return;
		this.viewMode = mode;
		writeStoredHallBookingViewMode(mode);
		this.syncHallBookingQuery({ mode });
		const { resources, bookings } = this.applyResourceTree(this.bookingRows);
		this.lastResourceTree = resources || [];
		if (mode === 'ledger') this.refreshLedgerView(bookings, resources);
		else this.refreshCalV2View(bookings, resources);
		const { from, to } = this.visibleRange();
		const key = `${from.getTime()}:${to.getTime()}`;
		if (key !== this.lastVisibleRangeKey) this.reloadEventsForVisibleRange();
		else if (mode === 'ledger') this.refreshLedgerView();
		else this.refreshCalV2View();
	}

	trackLedgerCol = (_: number, col: HallLedgerColumn) => col?.Id;
	trackCalV2Col = (_: number, col: HallCalV2Column) => col?.Id;
	calV2SlotColClass = calV2SlotColClass;
	formatLedgerTotal = formatLedgerTotal;

	toggleCalV2Row(row: HallCalV2Row, ev?: Event) {
		ev?.stopPropagation?.();
		if (!row?.hasChildren) return;
		this.calV2CollapsedIds = toggleCalV2CollapsedId(this.calV2CollapsedIds, row.Id);
		this.calV2CollapsedSet = new Set(this.calV2CollapsedIds);
		this.resourcesExpanded = this.calV2CollapsedIds.length === 0;
		this.refreshCalV2View();
	}

	toggleCalV2ExpandAll(ev?: Event) {
		ev?.stopPropagation?.();
		const expand = !this.resourcesExpanded;
		this.resourcesExpanded = expand;
		this.calV2CollapsedIds = calV2CollapsedIdsForExpandAll(this.lastResourceTree, expand);
		this.calV2CollapsedSet = new Set(this.calV2CollapsedIds);
		this.refreshCalV2View();
	}

	onCalV2BookingClick(cell: HallLedgerCellBooking, row: HallCalV2Row, ev: Event) {
		ev?.stopPropagation?.();
		if (!cell?.raw) return;
		const booking = cell.raw;
		this.openBook({ IDHall: booking.IDHall || row.IDHall, Id: booking.IDHall || row.IDHall, Name: booking.HallName || row.Name }, booking);
	}

	onCalV2CellClick(row: HallCalV2Row, col: HallCalV2Column, ev: Event) {
		ev?.stopPropagation?.();
		if (this.consumeGridClickSuppress()) return;
		if (!row?.isBookable || row?.isGroup) return;
		const cells: HallLedgerCellBooking[] = row?.[col.property] || [];
		if (cells.length) return;
		const hallId = Number(row.IDHall);
		if (!Number.isFinite(hallId) || hallId <= 0) return;
		let from: Date | undefined;
		let to: Date | undefined;
		if (col?.unit === 'hour') {
			from = new Date(col.start);
			to = new Date(col.end);
		} else if (col?.start) {
			from = new Date(col.start.getFullYear(), col.start.getMonth(), col.start.getDate(), 11, 0, 0);
			to = new Date(col.start.getFullYear(), col.start.getMonth(), col.start.getDate(), 15, 0, 0);
		}
		this.openBook({ IDHall: hallId, Id: hallId, Name: row.Name }, null, from, to);
	}

	onLedgerBookingClick(cell: HallLedgerCellBooking, col: HallLedgerColumn, ev: Event) {
		ev?.stopPropagation?.();
		if (!cell?.raw) return;
		const booking = cell.raw;
		this.openBook({ IDHall: booking.IDHall || col.Id, Id: booking.IDHall || col.Id, Name: booking.HallName || col.Name }, booking);
	}

	onLedgerCellClick(row: any, col: HallLedgerColumn, ev: Event) {
		ev?.stopPropagation?.();
		if (this.consumeGridClickSuppress()) return;
		if (row?.isSubtotal) return;
		const cells: HallLedgerCellBooking[] = row?.[col.property] || [];
		if (cells.length) return;
		const day = row?.DateObj instanceof Date ? row.DateObj : parseDateTimeLocal(row?.Date);
		const from = day ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), 11, 0, 0) : undefined;
		const to = day ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), 15, 0, 0) : undefined;
		this.openBook({ IDHall: col.Id, Id: col.Id, Name: col.Name }, null, from, to);
	}

	calV2RowIndex(row: HallCalV2Row): number {
		return this.calV2Rows.indexOf(row);
	}

	ledgerRowIndex(row: any): number {
		return this.ledgerRows.indexOf(row);
	}

	isGridSelect(rowIndex: number, colIndex: number): boolean {
		return this.gridSelectKeys.has(gridSelectKey(rowIndex, colIndex));
	}

	isGridBlocked(rowIndex: number, colIndex: number): boolean {
		return this.gridBlockedKeys.has(gridSelectKey(rowIndex, colIndex));
	}

	onCalNameColResizeStart(ev: PointerEvent) {
		if (ev.button != null && ev.button !== 0) return;
		// Do not preventDefault — that suppresses dblclick (fit-to-column).
		ev.stopPropagation();
		this.endCalNameColResize(true);
		const el = (ev.currentTarget as HTMLElement) || null;
		this.nameColResize = {
			pointerId: ev.pointerId,
			startX: ev.clientX,
			startW: this.calNameColWidth,
			el,
		};
		document.addEventListener('pointermove', this.onDocNameColResizeMove, true);
		document.addEventListener('pointerup', this.onDocNameColResizeEnd, true);
		document.addEventListener('pointercancel', this.onDocNameColResizeEnd, true);
		el?.addEventListener('lostpointercapture', this.onDocNameColResizeEnd, true);
		try {
			el?.setPointerCapture?.(ev.pointerId);
		} catch {
			/* ignore — document listeners still end the drag */
		}
	}

	onCalNameColResizeMove(ev: PointerEvent) {
		const drag = this.nameColResize;
		if (!drag || ev.pointerId !== drag.pointerId) return;
		ev.preventDefault();
		ev.stopPropagation();
		this.calNameColWidth = nextHallBookingCalNameColWidth(drag.startW, ev.clientX - drag.startX);
	}

	onCalNameColResizeEnd(ev: PointerEvent) {
		const drag = this.nameColResize;
		if (!drag) return;
		if (ev?.pointerId != null && ev.pointerId !== drag.pointerId) return;
		ev?.preventDefault?.();
		ev?.stopPropagation?.();
		this.endCalNameColResize(false);
	}

	/** Clear drag listeners; `revert` restores start width (Esc / leave), else persist. */
	private endCalNameColResize(revert: boolean) {
		const drag = this.nameColResize;
		if (!drag) return;
		if (revert) this.calNameColWidth = drag.startW;
		else writeStoredHallBookingCalNameColWidth(this.calNameColWidth);
		this.nameColResize = null;
		document.removeEventListener('pointermove', this.onDocNameColResizeMove, true);
		document.removeEventListener('pointerup', this.onDocNameColResizeEnd, true);
		document.removeEventListener('pointercancel', this.onDocNameColResizeEnd, true);
		drag.el?.removeEventListener('lostpointercapture', this.onDocNameColResizeEnd, true);
		try {
			if (drag.el?.hasPointerCapture?.(drag.pointerId)) {
				drag.el.releasePointerCapture(drag.pointerId);
			}
		} catch {
			/* ignore */
		}
	}

	/** Double-click resize handle → fit Name column to visible content (then clamp + persist). */
	onCalNameColFit(ev: MouseEvent) {
		ev.preventDefault();
		ev.stopPropagation();
		this.endCalNameColResize(true);
		const table =
			(ev.currentTarget as HTMLElement)?.closest?.('app-data-table.hall-cal-v2-table') ||
			(ev.target as Element | null)?.closest?.('app-data-table.hall-cal-v2-table');
		if (!table) return;
		const widths = this.measureCalNameColContentWidths(table);
		this.calNameColWidth = fitHallBookingCalNameColWidth(widths);
		writeStoredHallBookingCalNameColWidth(this.calNameColWidth);
	}

	/** Natural content widths for Name cells/header (ellipsis-safe via offscreen clone). */
	private measureCalNameColContentWidths(table: Element): number[] {
		const widths: number[] = [];
		const probe = document.createElement('div');
		probe.setAttribute('aria-hidden', 'true');
		probe.style.cssText =
			'position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none;display:block;width:max-content;max-width:none;white-space:nowrap;';
		document.body.appendChild(probe);
		try {
			table.querySelectorAll('.hall-cal-v2-name-col').forEach((cell) => {
				const host = cell as HTMLElement;
				const cs = getComputedStyle(host);
				const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
				const content = host.querySelector('.hall-cal-v2-name, .hall-cal-v2-expand-all') as HTMLElement | null;
				if (!content) {
					widths.push(Math.ceil(host.scrollWidth));
					return;
				}
				const clone = content.cloneNode(true) as HTMLElement;
				clone.querySelectorAll('.hall-cal-v2-name-text').forEach((t) => {
					const el = t as HTMLElement;
					el.style.maxWidth = 'none';
					el.style.overflow = 'visible';
					el.style.textOverflow = 'clip';
					el.style.whiteSpace = 'nowrap';
				});
				clone.style.maxWidth = 'none';
				clone.style.width = 'max-content';
				clone.style.overflow = 'visible';
				probe.replaceChildren(clone);
				widths.push(Math.ceil(clone.getBoundingClientRect().width + pad));
			});
		} finally {
			probe.remove();
		}
		return widths;
	}

	onGridPointerDown(ev: PointerEvent, mode: HallGridSelectMode) {
		if (ev.button != null && ev.button !== 0) return;
		const t = ev.target as Element | null;
		if (t?.closest?.('.hall-ledger-event')) return;
		if (t?.closest?.('.hall-cal-v2-name-resize')) return;
		const ptr = gridPointerFromElement(t);
		if (!ptr) return;
		const matrix =
			mode === 'calendar'
				? buildCalendarGridMatrix({ rows: this.calV2Rows, columns: this.calV2Columns })
				: buildLedgerGridMatrix({ rows: this.ledgerRows, columns: this.ledgerColumns });
		const cell = matrix[ptr.rowIndex]?.[ptr.colIndex];
		if (!cell) return;
		// Do NOT setPointerCapture here — capture on pointerdown drops the following click
		// for a no-move tap, so "+" sometimes never opens the book modal.
		this.gridDrag = {
			mode,
			pointerId: ev.pointerId,
			startX: ev.clientX,
			startY: ev.clientY,
			armed: false,
			anchor: ptr,
			focus: ptr,
			matrix,
			captureEl: ev.currentTarget as Element,
		};
	}

	onGridPointerMove(ev: PointerEvent) {
		const drag = this.gridDrag;
		if (!drag || ev.pointerId !== drag.pointerId) return;
		if (!drag.armed) {
			const nowArmed = isDragArmed(ev.clientX - drag.startX, ev.clientY - drag.startY);
			if (shouldCapturePointerOnArm(drag.armed, nowArmed)) {
				drag.armed = true;
				(ev.currentTarget as HTMLElement)?.classList?.add?.('hall-grid-drag-armed');
				try {
					(ev.currentTarget as HTMLElement)?.setPointerCapture?.(ev.pointerId);
				} catch {
					/* ignore */
				}
			} else {
				return;
			}
		}
		const hit = document.elementFromPoint(ev.clientX, ev.clientY);
		const ptr = gridPointerFromElement(hit) || drag.focus;
		drag.focus = ptr;
		this.applyGridHighlight(
			refineGridSelectWindow(
				buildGridSelectRect({ mode: drag.mode, matrix: drag.matrix, anchor: drag.anchor, focus: ptr }),
				drag.mode === 'calendar' && this.calV2Columns[0]?.unit === 'hour' ? 'hour' : 'day'
			)
		);
	}

	onGridPointerUp(ev: PointerEvent) {
		const drag = this.gridDrag;
		if (!drag || ev.pointerId !== drag.pointerId) return;
		const armed = drag.armed || isDragArmed(ev.clientX - drag.startX, ev.clientY - drag.startY);
		const hit = document.elementFromPoint(ev.clientX, ev.clientY);
		const ptr = gridPointerFromElement(hit) || drag.focus;
		const unitHint = drag.mode === 'calendar' && this.calV2Columns[0]?.unit === 'hour' ? 'hour' : 'day';
		const rect = refineGridSelectWindow(
			buildGridSelectRect({ mode: drag.mode, matrix: drag.matrix, anchor: drag.anchor, focus: ptr }),
			unitHint
		);
		this.clearGridDrag(ev);
		const commit = resolveGridDragCommit({ armed, rect });
		if (!commit) return;
		// Drag owns openBook; suppress the trailing click once (auto-clears if click never fires).
		armGridClickSuppress(this.gridClickSuppress);
		if (!commit.open) {
			this.clearGridHighlight();
			this.env.showMessage('No empty slots in selection', 'warning');
			return;
		}
		const args = openBookArgsFromGridSelect(commit.rect);
		this.clearGridHighlight();
		if (!args) return;
		const name =
			drag.mode === 'calendar'
				? this.calV2Rows.find((r) => Number(r.IDHall) === args.hallId)?.Name
				: this.ledgerColumns.find((c) => Number(c.Id) === args.hallId)?.Name;
		this.openBook({ IDHall: args.hallId, Id: args.hallId, Name: name || String(args.hallId) }, null, args.from, args.to, args.hallIds);
	}

	onGridPointerCancel(ev: PointerEvent) {
		if (!this.gridDrag || ev.pointerId !== this.gridDrag.pointerId) return;
		this.clearGridDrag(ev);
		this.clearGridHighlight();
	}

	@HostListener('document:keydown.escape')
	onGridSelectEscape() {
		if (this.nameColResize) {
			this.endCalNameColResize(true);
			return;
		}
		if (!this.gridDrag && !this.gridSelectKeys.size && !this.gridBlockedKeys.size) return;
		this.clearGridDrag();
		this.clearGridHighlight();
	}

	private applyGridHighlight(rect: ReturnType<typeof buildGridSelectRect>) {
		const { select, blocked } = gridSelectHighlightKeys(rect);
		this.gridSelectKeys = select;
		this.gridBlockedKeys = blocked;
	}

	private clearGridHighlight() {
		this.gridSelectKeys = new Set();
		this.gridBlockedKeys = new Set();
	}

	private clearGridDrag(ev?: PointerEvent) {
		const drag = this.gridDrag;
		if (drag?.captureEl && ev) {
			try {
				(drag.captureEl as HTMLElement).releasePointerCapture?.(drag.pointerId);
			} catch {
				/* ignore */
			}
			(drag.captureEl as HTMLElement).classList?.remove?.('hall-grid-drag-armed');
		}
		this.gridDrag = null;
	}

	private consumeGridClickSuppress(): boolean {
		return consumeGridClickSuppressState(this.gridClickSuppress);
	}

	/** Toolbar list badge: Submitted only, and only for approvers. */
	get pendingApprovalBadgeCount(): number {
		return countPendingApprovalBookings(this.bookingRows, !!this.pageConfig?.canApprove);
	}

	async openBookingList() {
		const modal = await this.modalController.create({
			component: HallBookingListModalPage,
			cssClass: 'form-2columns',
			breakpoints: [0, 0.25, 0.5, 0.75, 1],
			initialBreakpoint: 0.75,
			handleBehavior: 'cycle',
			expandToScroll: false,
			componentProps: {
				bookings: this.bookingRows,
				statusList: this.statusList,
				pageConfigCanSubmit: !!this.pageConfig?.canSubmit,
				pageConfigCanApprove: !!this.pageConfig?.canApprove,
				pageConfigCanDelete: !!this.pageConfig?.canDelete,
				pageConfigCanCancel: !!this.pageConfig?.canCancel,
			},
		});
		await modal.present();
		const { data } = await modal.onWillDismiss();
		if (data?.saved) this.reloadEventsForVisibleRange();
		if (data?.booking) {
			const b = data.booking;
			await this.openBook({ IDHall: b.IDHall, Id: b.IDHall, Name: b.HallName }, b);
		}
	}

	async openBook(hall?: any, booking?: any, from?: Date, to?: Date, hallIds?: number[]) {
		// Recover latch if a prior present() aborted without a live modal host.
		if (this.bookModalOpen) {
			const live = !!(document.querySelector('app-hall-book-modal') || document.querySelector('ion-modal.show-modal'));
			if (!live) this.bookModalOpen = false;
		}
		if (this.bookModalOpen) return;
		this.bookModalOpen = true;
		let dismissed = false;
		const releaseLatch = () => {
			if (dismissed) return;
			dismissed = true;
			this.bookModalOpen = false;
		};
		try {
			let bookingProp = booking;
			const hallId = Number(hall?.IDHall || hall?.Id || 0);
			const hasHall = Number.isFinite(hallId) && hallId > 0;
			const hasTimeRange = !!(from || to);
			const appendNewSlot = shouldAppendNewHallBookingSlot({
				bookingId: booking?.Id,
				opportunityId: this.focusOpportunityId,
				hasHall,
				hasTimeRange,
			});
			// Create from deal-detail deep-link: preselect + lock that deal.
			if (!bookingProp && this.focusOpportunityId) {
				const hit = (this.bookingRows || []).find((b) => Number(b?.IDOpportunity) === this.focusOpportunityId);
				bookingProp = hallBookingCreateSeedFromOpportunity({
					opportunityId: this.focusOpportunityId,
					opportunityName: hit?.OpportunityName,
					opportunityCode: hit?.OpportunityCode,
				});
			}
			const defaultFrom = from ? toDateTimeLocalValue(from) : bookingProp?.DateTimeFrom ? toDateTimeLocalValue(bookingProp.DateTimeFrom) : '';
			const defaultTo = to ? toDateTimeLocalValue(to) : bookingProp?.DateTimeTo ? toDateTimeLocalValue(bookingProp.DateTimeTo) : '';
			const defaultHallIds = (hallIds || []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
			const modal = await this.modalController.create({
				component: HallBookModalPage,
				cssClass: 'form-1column',
				breakpoints: [0, 0.5, 0.75, 1],
				initialBreakpoint: 0.75,
				handleBehavior: 'cycle',
				expandToScroll: false,
				componentProps: {
					hall,
					booking: bookingProp,
					centers: this.branchMeta(),
					defaultFrom,
					defaultTo,
					defaultHallIds,
					branchQuery: this.branchQuery,
					hallOptions: bookableHallSelectOptions(this.hallRows, this.lineRows),
					pageConfigCanSubmit: !!this.pageConfig?.canSubmit,
					pageConfigCanApprove: !!this.pageConfig?.canApprove,
					pageConfigCanDelete: !!this.pageConfig?.canDelete,
					appendNewSlot,
				},
			});
			// Release latch on dismiss even if present() throws later / caller abandons await.
			modal.onDidDismiss().then((res) => {
				releaseLatch();
				if (res?.data?.saved) this.reloadEventsForVisibleRange();
			});
			await modal.present();
			await modal.onWillDismiss();
		} catch {
			/* present/dismiss can fail if ionic modal chunk fails to load */
			releaseLatch();
		} finally {
			releaseLatch();
		}
	}

	goCatalogue() {
		this.nav('/hall');
	}
}
