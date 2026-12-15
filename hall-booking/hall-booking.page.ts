import { Component, inject, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular/lazy';
import { TranslateService } from '@ngx-translate/core';
import { FullCalendarComponent } from '@fullcalendar/angular';
import resourceTimelinePlugin from '@fullcalendar/angular-scheduler/resource-timeline';
import interactionPlugin from '@fullcalendar/angular/interaction';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { fcClassicThemePlugin } from 'src/app/services/fullcalendar/fc-classic-theme';
import { lib } from 'src/app/services/static/global-functions';
import { CRM_HallProvider, CRM_OpportunityProvider, SYS_StatusProvider } from 'src/app/services/static/services.service';
import { CRM_HallBookingService } from '../.services/hall-booking.service';
import { centerOptions } from '../hall-detail/hall.util';
import {
	applyHallCalendarRowHover,
	buildHallResourceTree,
	buildTimeSlots,
	collectGroupResources,
	applyHallEventFocus,
	eventsFromBookings,
	groupSlotSubtotalEvents,
	hallIdsWithLinesFrom,
	HallSlotUnit,
	hallCalendarSlotUnit,
	isBookableLeaf,
	markHallFcDatagridCell,
	markHallFcSlotChrome,
	markHallFcTimelineLane,
	resolveHallResourceIdFromPointer,
} from './hall-booking-calendar.util';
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
	buildLedgerHallColumns,
	buildLedgerRows,
	fcViewFromRangeUnit,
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
	mergeHallBookingQueryParams,
	rangeUnitFromFcView,
	readStoredHallBookingRangeUnit,
	readStoredHallBookingViewMode,
	shiftLedgerAnchor,
	toDateKey,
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
import { createLunarDateElement } from './hall-booking-lunar.util';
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
	@ViewChild('calendar') calendarComponent: FullCalendarComponent;

	hallRows: any[] = [];
	lineRows: any[] = [];
	/** Full catalogue in branch scope — filter chip options (Floor/Kind) stay stable while search is active. */
	catalogueHallRows: any[] = [];
	catalogueLineRows: any[] = [];
	bookingRows: any[] = [];
	/** SYS_Status children of HallBookingStatus — Color drives calendar/ledger paint. */
	statusList: any[] = [];
	fc: any = null;
	resourcesExpanded = true;
	hideUnbooked = false;
	filterState: HallBookingFilterState = emptyHallBookingFilter();
	private loadingRange = false;
	private pendingReload = false;
	/** Skip datesSet→reload while we push resources/events (setOption can re-enter datesSet). */
	private suppressDatesSet = false;
	private lastVisibleRangeKey = '';
	private hallHoverWired = false;
	private hallHoverResourceId: string | null = null;
	/** Prevent stacked HallBook modals when FC fires select + other handlers together. */
	private bookModalOpen = false;
	/** Deep-link from opportunity (?date=&booking=&idOpportunity=; optional ?view=&mode= from in-page sync). */
	private focusDate: Date | null = null;
	private focusView: string | null = null;
	private focusBookingId: number | null = null;
	private focusOpportunityId: number | null = null;
	/** Theme `.blink` on focused booking for the first 2s after deep-link paint. */
	focusBlinkActive = false;
	private focusBlinkTimer: ReturnType<typeof setTimeout> | null = null;
	/** True once deep-link focus ids are set — loadedData runs blink/scroll after paint. */
	private deepLinkFocusPending = false;

	/** Calendar / calendar-v2 / ledger. Restored from localStorage unless ?mode= is set. */
	viewMode: HallBookingViewMode = readStoredHallBookingViewMode() || 'calendar';
	/** Day / Week / Month — restored from localStorage unless ?view= is set (in-page sync only). */
	rangeUnit: HallLedgerRangeUnit = readStoredHallBookingRangeUnit() || 'week';
	anchorDate: Date = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
	ledgerColumns: HallLedgerColumn[] = [];
	ledgerRows: any[] = [];
	/** Calendar v2: halls × day/hour slots (datatable). */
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

	calendarOptions: any = {
		plugins: [fcClassicThemePlugin, resourceTimelinePlugin, interactionPlugin],
		schedulerLicenseKey: 'CC-Attribution-NonCommercial-NoDerivatives',
		initialView: fcViewFromRangeUnit(readStoredHallBookingRangeUnit() || 'week'),
		height: '100%',
		timeZone: 'local',
		aspectRatio: 1.5,
		headerToolbar: false,
		firstDay: 1,
		weekends: true,
		nowIndicator: true,
		selectable: true,
		selectMirror: true,
		displayEventTime: false,
		editable: false,
		resourcesInitiallyExpanded: true,
		resourceColumnsWidth: '320px',
		/** Shared column width for Day / Week / Month — wide enough for solar + lunar on one row. */
		slotMinWidth: 148,
		views: {
			resourceTimelineDay: {
				slotDuration: '01:00',
				slotHeaderFormat: [{ hour: '2-digit', minute: '2-digit', hour12: false }],
			},
			resourceTimelineWeek: {
				slotDuration: { days: 1 },
				dayHeaderFormat: { weekday: 'short', month: 'numeric', day: 'numeric', omitCommas: true },
			},
			/** One column per calendar day across the visible month. */
			resourceTimelineMonth: {
				type: 'resourceTimeline',
				duration: { months: 1 },
				slotDuration: { days: 1 },
				slotHeaderFormat: [{ weekday: 'short', day: 'numeric', omitCommas: true }],
			},
		},
		slotHeaderFormat: [{ weekday: 'short', day: '2-digit', month: '2-digit', omitCommas: true }],
		/** Week/Month day columns: solar label + âm lịch `<small class="lunar-date">dd/MM</small>`. Day view keeps hours. */
		slotHeaderContent: (arg: any) => {
			const viewType = String(arg?.view?.type || '');
			if (viewType === 'resourceTimelineDay') return true;
			const date: Date | undefined = arg?.date;
			if (!date || Number.isNaN(date.getTime())) return true;
			const wrap = document.createElement('div');
			wrap.className = 'hall-slot-date';
			const main = document.createElement('div');
			main.className = 'hall-slot-date-solar';
			main.textContent = arg?.text || '';
			wrap.appendChild(main);
			const lunarEl = createLunarDateElement(date);
			if (lunarEl) wrap.appendChild(lunarEl);
			return { domNodes: [wrap] };
		},
		resourceColumns: [
			{
				field: 'Name',
				headerDidMount: (arg: any) => {
					markHallFcDatagridCell(arg?.el, { isHeader: true });
				},
				headerContent: () => this.buildNameHeader(),
				width: 220,
				cellDidMount: (arg: any) => {
					markHallFcDatagridCell(arg?.el);
					const t = arg?.resource?.extendedProps?.nodeType;
					if (t === 'branch' || t === 'floor') arg?.el?.classList?.add('hall-row-subtotal');
				},
				cellContent: (arg) => {
					const el = document.createElement('div');
					const t = arg.resource.extendedProps?.nodeType || '';
					el.className = 'hall-resource-name' + (t ? ` is-${t}` : '');
					el.innerText = arg.resource.extendedProps?.Name || arg.resource.title || '';
					return { domNodes: [el] };
				},
			},
			{
				field: 'Subtotal',
				/** Do not set headerClass/cellClass — FC7 theme classes are hashed; override wipes layout. */
				headerDidMount: (arg: any) => {
					markHallFcDatagridCell(arg?.el, { isHeader: true });
					arg?.el?.classList?.add('hall-col-subtotal');
				},
				cellDidMount: (arg: any) => {
					markHallFcDatagridCell(arg?.el);
					arg?.el?.classList?.add('hall-col-subtotal');
					const t = arg?.resource?.extendedProps?.nodeType;
					if (t === 'branch' || t === 'floor') arg?.el?.classList?.add('hall-row-subtotal');
				},
				headerContent: () => {
					const el = document.createElement('div');
					el.className = 'hall-resource-subtotal-header';
					el.textContent = 'Σ';
					el.title = this.translate.instant('Subtotal') || 'Subtotal';
					return { domNodes: [el] };
				},
				width: 40,
				cellContent: (arg) => {
					const el = document.createElement('div');
					el.className = 'hall-resource-subtotal';
					const text = arg.resource.extendedProps?.Subtotal || '';
					el.innerText = text;
					if (text) el.title = text;
					return { domNodes: [el] };
				},
			},
		],
		resources: [],
		events: [],
		/** Match buildHallResourceTree sibling `order` — do not re-sort by id/title (that put Adora before Le Dong while ledger used name order). */
		resourceOrder: 'order',
		/** Subtotal cells: number only — suppress FC time label ("12a") and event chrome. */
		eventContent: (arg: any) => {
			if (arg?.event?.extendedProps?.isSubtotal) {
				const el = document.createElement('div');
				el.className = 'hall-slot-subtotal-num';
				el.textContent = String(arg.event.extendedProps.count ?? arg.event.title ?? '');
				return { domNodes: [el] };
			}
			return true;
		},
		/** Append stable markers — never replace FC7 theme `resource*Class` strings (hashed). */
		resourceLaneDidMount: (arg: any) => {
			markHallFcTimelineLane(arg?.el);
			const t = arg?.resource?.extendedProps?.nodeType;
			if (t === 'branch' || t === 'floor') arg?.el?.classList?.add('hall-row-subtotal');
		},
		resourceCellDidMount: (arg: any) => {
			markHallFcDatagridCell(arg?.el);
			const t = arg?.resource?.extendedProps?.nodeType;
			if (t === 'branch' || t === 'floor') arg?.el?.classList?.add('hall-row-subtotal');
		},
		slotHeaderDidMount: (arg: any) => markHallFcSlotChrome(arg?.el),
		slotLaneDidMount: (arg: any) => markHallFcSlotChrome(arg?.el),
		datesSet: this.onDatesSet.bind(this),
		// selectable already fires `select` on a single-cell click — do NOT also bind dateClick
		// or one tap opens two (or more) book modals.
		select: this.onSelect.bind(this),
		eventClick: this.onEventClick.bind(this),
	};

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
				this.focusView = view;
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
		if (modeChanged && mode === 'calendar') {
			setTimeout(() => this.syncCalendarAfterMount(), 50);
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
			else if (this.viewMode === 'calendar-v2') this.refreshCalV2View(bookings, resources);
		}
	}

	ionViewWillLeave() {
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
			this.calendarOptions.initialDate = d;
		}
		const view = hallBookingViewFromQuery(qp?.get?.('view'));
		if (view) {
			this.focusView = view;
			this.calendarOptions.initialView = view;
			this.rangeUnit = rangeUnitFromFcView(view);
		}
		const mode = hallBookingModeFromQuery(qp?.get?.('mode'));
		if (mode) this.viewMode = mode;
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
			this.stripCalendarBlink();
		}, 2000);
	}

	/** Remove `.blink` from FullCalendar events so a later re-render does not keep blinking. */
	private stripCalendarBlink() {
		const api = this.calendarComponent?.getApi?.() || this.fc;
		api?.getEvents?.()?.forEach((ev: any) => {
			const names = String(ev.className || '')
				.split(/\s+/)
				.filter(Boolean);
			if (!names.includes('blink')) return;
			ev.setProp?.('className', names.filter((c: string) => c !== 'blink').join(' '));
		});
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
		if (this.viewMode === 'calendar') {
			setTimeout(() => this.syncCalendarAfterMount(), 50);
		} else if (this.focusBookingId || this.focusOpportunityId) {
			this.scrollFocusEventIntoView();
			this.beginFocusBlinkCountdown();
		}
		super.loadedData(event);
	}

	isCalV2Collapsed(id: string): boolean {
		return this.calV2CollapsedSet.has(String(id || ''));
	}

	/** Wire FullCalendar after it mounts (initial load or switch back from ledger). */
	private syncCalendarAfterMount() {
		this.fc = this.calendarComponent?.getApi?.();
		const view = this.focusView || fcViewFromRangeUnit(this.rangeUnit);
		const target = this.focusDate || this.anchorDate;
		// Mute datesSet so remount/switch does not rewrite anchorDate (week/day jump).
		this.suppressDatesSet = true;
		try {
			this.fc?.gotoDate?.(target);
			this.fc?.changeView?.(view);
			this.fc?.gotoDate?.(target);
			this.fc?.updateSize?.();
		} finally {
			requestAnimationFrame(() => {
				this.suppressDatesSet = false;
			});
		}
		this.wireHallRowHover();
		this.wireNameHeaderExpander();
		this.scrollFocusEventIntoView();
		this.beginFocusBlinkCountdown();
		this.focusView = null;
		this.focusDate = null;
	}

	/** After deep-link: center the highlighted booking (calendar + ledger). Retries until laid out. */
	private scrollFocusEventIntoView(attempt = 0) {
		if (!this.focusBookingId && !this.focusOpportunityId) return;
		const delay = attempt === 0 ? 160 : 100;
		setTimeout(() => {
			const el = pickVisibleFocusElement(document.querySelectorAll('.fc-event.hall-event-focus, .hall-ledger-event.hall-event-focus, .hall-cal-v2-table .hall-ledger-event.hall-event-focus'));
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
	 * Name header label only — expand-all sits in FC's expander placeholder so "Tên" lines up with row names.
	 * Do not mutate the expander from here on every header paint (that re-enters FC and freezes the tab).
	 */
	private buildNameHeader(): { domNodes: HTMLElement[] } {
		const wrap = document.createElement('div');
		wrap.className = 'hall-name-header';
		wrap.textContent = this.translate.instant('Name') || 'Name';
		return { domNodes: [wrap] };
	}

	/** Idempotent: wire once; later calls only refresh icon/title. */
	private wireNameHeaderExpander() {
		const slot = document.querySelector('app-hall-booking .fc-datagrid-header .fc-datagrid-cell:not(.hall-col-subtotal) .fc-datagrid-expander') as HTMLElement | null;
		if (!slot) return;
		slot.classList.add('hall-header-expander');
		let btn = slot.querySelector('.hall-expand-toggle') as HTMLButtonElement | null;
		if (!btn) {
			slot.innerHTML = '';
			btn = document.createElement('button');
			btn.type = 'button';
			btn.className = 'hall-expand-toggle';
			const icon = document.createElement('span');
			icon.className = 'fc-icon';
			btn.appendChild(icon);
			btn.addEventListener('click', (ev) => {
				ev.preventDefault();
				ev.stopPropagation();
				this.toggleAllResources(!this.resourcesExpanded);
			});
			slot.appendChild(btn);
		}
		btn.title = this.translate.instant(this.resourcesExpanded ? 'Collapse all' : 'Expand all');
		const icon = btn.querySelector('.fc-icon') as HTMLElement | null;
		if (icon) {
			icon.className = 'fc-icon ' + (this.resourcesExpanded ? 'fc-icon-minus-square' : 'fc-icon-plus-square');
		}
	}

	private slotUnit(): HallSlotUnit {
		const view = this.calendarComponent?.getApi?.()?.view?.type || this.fc?.view?.type || this.calendarOptions.initialView;
		return hallCalendarSlotUnit(view);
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
		this.calendarOptions.resources = resources;
		return { resources, bookings: visible.bookings, hallIdsWithLines: visible.hallIdsWithLines };
	}

	/**
	 * Push resources+events in one FC batch.
	 * Never setOption('resourceColumns') here — that re-paints the header, re-wires the
	 * expander, and can re-enter FullCalendar until the tab freezes (seen on Search apply).
	 */
	private refreshCalendarView() {
		const { resources, bookings, hallIdsWithLines } = this.applyResourceTree(this.bookingRows);
		this.lastResourceTree = resources || [];
		// Pass the same resource tree so ledger / calendar-v2 order = calendar row order.
		this.refreshLedgerView(bookings, resources);
		this.refreshCalV2View(bookings, resources);
		const events = this.buildCalendarEvents(bookings, resources, hallIdsWithLines);
		this.calendarOptions.resources = resources;
		this.calendarOptions.events = events;
		const api: any = this.calendarComponent?.getApi?.() || this.fc;
		if (!api || this.viewMode !== 'calendar') return;
		this.suppressDatesSet = true;
		const apply = () => {
			api.setOption('resources', resources);
			api.setOption('events', events);
		};
		try {
			if (typeof api.batchRendering === 'function') api.batchRendering(apply);
			else apply();
		} finally {
			// Release after FC + Angular settle; keep datesSet muted during that paint.
			requestAnimationFrame(() => {
				this.suppressDatesSet = false;
			});
		}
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
		if (this.viewMode === 'calendar-v2') {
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

	private buildCalendarEvents(bookings: any[], resources: any[], hallIdsWithLines?: Set<number>) {
		const getCss = (n: string) => lib.getCssVariableValue(n);
		const bookingEvents = applyHallEventFocus(eventsFromBookings(bookings, getCss, hallIdsWithLines, this.statusList), {
			bookingId: this.focusBookingId,
			opportunityId: this.focusOpportunityId,
			blink: this.focusBlinkActive,
		});
		const { from, to } = this.visibleRange();
		const slots = buildTimeSlots(from, to, this.slotUnit());
		const groups = collectGroupResources(resources);
		const subtotals = groupSlotSubtotalEvents(groups, bookings, slots, getCss);
		return [...bookingEvents, ...subtotals];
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
		this.calendarOptions.events = [];
		this.calendarOptions.resources = [];
		const api: any = this.calendarComponent?.getApi?.() || this.fc;
		if (api) {
			this.suppressDatesSet = true;
			try {
				if (typeof api.batchRendering === 'function') {
					api.batchRendering(() => {
						api.setOption('resources', []);
						api.setOption('events', []);
					});
				} else {
					api.setOption('resources', []);
					api.setOption('events', []);
				}
			} finally {
				requestAnimationFrame(() => {
					this.suppressDatesSet = false;
				});
			}
		}
		this.pageConfig.showSpinner = true;
		try {
			await this.loadHallResources();
			await this.reloadEventsForVisibleRange();
		} finally {
			this.pageConfig.showSpinner = false;
		}
	}

	toggleAllResources(expand: boolean) {
		this.resourcesExpanded = expand;
		const api: any = this.calendarComponent?.getApi?.() || this.fc;
		if (!api?.dispatch) {
			this.calendarOptions.resourcesInitiallyExpanded = expand;
			this.applyResourceTree(this.bookingRows);
			return;
		}
		const store = api.getCurrentData?.()?.resourceStore || {};
		const parentIds = new Set<string>();
		Object.keys(store).forEach((id) => {
			const p = store[id]?.parentId;
			if (p) parentIds.add(p);
		});
		parentIds.forEach((id) => {
			api.dispatch({ type: 'SET_RESOURCE_ENTITY_EXPANDED', id, isExpanded: expand });
		});
		this.wireNameHeaderExpander();
	}

	onDatesSet() {
		if (this.suppressDatesSet || this.viewMode !== 'calendar') return;
		const api = this.calendarComponent?.getApi?.() || this.fc;
		if (api?.view?.type) {
			const unit = rangeUnitFromFcView(api.view.type);
			if (unit !== this.rangeUnit) {
				this.rangeUnit = unit;
				writeStoredHallBookingRangeUnit(unit);
				this.syncHallBookingQuery({ view: unit });
			}
		}
		// Prefer FC active window start so calendar ↔ ledger share the same week/day bounds.
		const active = api?.view?.activeStart;
		const cursor = active || api?.getDate?.();
		if (cursor) {
			const d = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
			const { from } = ledgerRangeBounds(d, this.rangeUnit, 1);
			this.anchorDate = new Date(from.getFullYear(), from.getMonth(), from.getDate());
		}
		const { from, to } = this.visibleRange();
		const key = `${from.getTime()}:${to.getTime()}`;
		if (key === this.lastVisibleRangeKey) return;
		this.lastVisibleRangeKey = key;
		this.reloadEventsForVisibleRange();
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
		if (this.viewMode === 'calendar') {
			const api = this.calendarComponent?.getApi?.() || this.fc;
			if (api) {
				api.gotoDate(d);
				return;
			}
		}
		this.reloadEventsForVisibleRange();
	}

	fcPrev() {
		if (this.viewMode === 'calendar') {
			this.calendarComponent?.getApi()?.prev();
			return;
		}
		this.anchorDate = shiftLedgerAnchor(this.anchorDate, this.rangeUnit, -1);
		this.lastVisibleRangeKey = '';
		this.reloadEventsForVisibleRange();
	}

	fcNext() {
		if (this.viewMode === 'calendar') {
			this.calendarComponent?.getApi()?.next();
			return;
		}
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
		if (this.viewMode === 'calendar') {
			const api = this.calendarComponent?.getApi?.() || this.fc;
			if (api) {
				api.changeView(fcViewFromRangeUnit(unit));
				return;
			}
		}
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

	/** Switch calendar ↔ calendar-v2 ↔ ledger keeping the same anchorDate + Day/Week/Month window. */
	onViewModeChange(ev: CustomEvent) {
		const mode = ev?.detail?.value as HallBookingViewMode;
		if (mode !== 'calendar' && mode !== 'calendar-v2' && mode !== 'ledger') return;
		if (mode === this.viewMode) return;
		this.viewMode = mode;
		writeStoredHallBookingViewMode(mode);
		this.syncHallBookingQuery({ mode });
		if (mode === 'calendar') {
			setTimeout(() => {
				this.syncCalendarAfterMount();
				const { from, to } = this.visibleRange();
				const key = `${from.getTime()}:${to.getTime()}`;
				if (key !== this.lastVisibleRangeKey) this.reloadEventsForVisibleRange();
			}, 50);
			return;
		}
		{
			const { resources, bookings } = this.applyResourceTree(this.bookingRows);
			this.lastResourceTree = resources || [];
			if (mode === 'ledger') this.refreshLedgerView(bookings, resources);
			else this.refreshCalV2View(bookings, resources);
		}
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
		if (row?.isSubtotal) return;
		const cells: HallLedgerCellBooking[] = row?.[col.property] || [];
		if (cells.length) return;
		const day = row?.DateObj instanceof Date ? row.DateObj : parseDateTimeLocal(row?.Date);
		const from = day ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), 11, 0, 0) : undefined;
		const to = day ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), 15, 0, 0) : undefined;
		this.openBook({ IDHall: col.Id, Id: col.Id, Name: col.Name }, null, from, to);
	}

	/** Sync left label + right lane hover using the same token as app-data-table. */
	private wireHallRowHover() {
		const root = (this.calendarComponent?.getApi?.()?.el || this.fc?.el) as HTMLElement | undefined;
		if (!root) return;
		if ((root as any)._hallRowHoverBound) return;
		(root as any)._hallRowHoverBound = true;
		this.hallHoverWired = true;
		const sync = (ev: PointerEvent) => {
			const id = resolveHallResourceIdFromPointer(root, ev.target, ev.clientY);
			if (id === this.hallHoverResourceId) return;
			this.hallHoverResourceId = id;
			applyHallCalendarRowHover(root, id);
		};
		// pointermove required: timeline day slots are one tall overlay without per-row resource ids.
		root.addEventListener('pointermove', sync);
		root.addEventListener('pointerover', sync);
		root.addEventListener('pointerleave', () => {
			this.hallHoverResourceId = null;
			applyHallCalendarRowHover(root, null);
		});
	}

	private hallFromResource(resource: any): any {
		const xp = resource?.extendedProps || {};
		const id = xp.IDHall || Number(resource?.id);
		return { IDHall: id, Id: id, Name: xp.Name || resource?.title };
	}

	async onSelect(arg: any) {
		arg.view?.calendar?.unselect?.();
		if (!isBookableLeaf(arg.resource)) return;
		await this.openBook(this.hallFromResource(arg.resource), null, arg.start, arg.end);
	}

	async onEventClick(arg: any) {
		if (arg.event?.extendedProps?.isSubtotal) return;
		const booking = arg.event?.extendedProps?.booking;
		if (!booking) return;
		await this.openBook({ IDHall: booking.IDHall, Id: booking.IDHall, Name: booking.HallName }, booking);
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

	async openBook(hall?: any, booking?: any, from?: Date, to?: Date) {
		if (this.bookModalOpen) return;
		this.bookModalOpen = true;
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
					branchQuery: this.branchQuery,
					hallOptions: bookableHallSelectOptions(this.hallRows, this.lineRows),
					pageConfigCanSubmit: !!this.pageConfig?.canSubmit,
					pageConfigCanApprove: !!this.pageConfig?.canApprove,
					pageConfigCanDelete: !!this.pageConfig?.canDelete,
					appendNewSlot,
				},
			});
			await modal.present();
			const { data } = await modal.onWillDismiss();
			if (data?.saved) this.reloadEventsForVisibleRange();
		} finally {
			this.bookModalOpen = false;
		}
	}

	goCatalogue() {
		this.nav('/hall');
	}
}
