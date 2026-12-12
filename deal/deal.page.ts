import { Component, ChangeDetectionStrategy } from '@angular/core';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular/lazy';
import { Location } from '@angular/common';
import { PageBase } from 'src/app/page-base';
import { PartnerProfileService } from 'src/app/components/partner-profile/partner-profile.service';
import { EnvService } from 'src/app/services/core/env.service';
import { CRM_ContactProvider, CRM_OpportunityProvider, CRM_PipelineProvider, CRM_PipelineStageProvider, HRM_StaffProvider } from 'src/app/services/static/services.service';
import { applyDealRowViews, buildStageTimelineSteps, daysInStage, indexById, isOverdue, missingIds, dealStatus, sortStages } from './deal-list.util';
import { partitionCrmServiceTypeTree } from '../crm-service-type.util';
import { DealStageTimelinePopoverComponent } from './deal-stage-timeline.popover';

@Component({
	selector: 'app-deal',
	templateUrl: 'deal.page.html',
	styleUrls: ['deal.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class DealPage extends PageBase {
	pipelineList: any[] = [];
	stageList: any[] = [];
	/** Stage filter options: the stage name with its pipeline, because stage names repeat between pipelines. */
	stageFilterList: any[] = [];
	serviceTypeList: any[] = [];
	ownerList: any[] = [];
	statusFilterList = [
		{ Id: 'false', Name: 'Open' },
		{ Id: 'true', Name: 'Closed' },
	];

	dealStatus = dealStatus;
	daysInStage = daysInStage;
	isOverdue = isOverdue;

	private stageById: { [id: number]: any } = {};
	private pipelineById: { [id: number]: any } = {};
	private serviceTypeById: { [id: number]: any } = {};
	private ownerById: { [id: number]: any } = {};
	private contactById: { [id: number]: any } = {};
	private stagesByPipeline: { [id: number]: any[] } = {};

	constructor(
		public pageProvider: CRM_OpportunityProvider,
		public pipelineProvider: CRM_PipelineProvider,
		public stageProvider: CRM_PipelineStageProvider,
		public contactProvider: CRM_ContactProvider,
		public staffProvider: HRM_StaffProvider,
		public modalController: ModalController,
		public popoverCtrl: PopoverController,
		public alertCtrl: AlertController,
		public loadingController: LoadingController,
		public env: EnvService,
		public navCtrl: NavController,
		public location: Location,
		private partnerProfile: PartnerProfileService
	) {
		super();
	}

	preLoadData(event?: any): void {
		this.pageConfig.sort = [{ Dimension: 'Id', Order: 'DESC' }];
		// Lookups only here (ngOnInit / branch switch). Refresh, search, paging go through loadData.
		// Pipeline config scope (company -> child branches) is decided by the BE, not by the client
		Promise.all([
			this.pipelineProvider.read({ Take: 100 }),
			this.stageProvider.read({ Take: 500 }),
			this.env.getType('CRMServiceType', true),
			this.staffProvider.read({ Take: 1000 }),
		])
			.then((values: any) => {
				this.pipelineList = values[0].data;
				this.stageList = values[1].data;
				const serviceTypes = values[2] || [];
				const root = (this.env as any).pv?.typeList?.find((d: any) => d.Code === 'CRMServiceType');
				const partitioned = partitionCrmServiceTypeTree(serviceTypes, root?.Id ?? null);
				this.serviceTypeList = partitioned.pickerOptions;
				this.ownerList = (values[3].data || []).map((s) => ({ Id: s.Id, Name: s.FullName || s.Name }));
				this.pipelineById = indexById(this.pipelineList);
				this.stageById = indexById(this.stageList);
				this.serviceTypeById = indexById(partitioned.all);
				this.ownerById = indexById(this.ownerList);
				this.stagesByPipeline = {};
				// Status bar = every stage of the pipeline, in Sort order
				this.stageList.forEach((st) => (this.stagesByPipeline[st.IDPipeline] = (this.stagesByPipeline[st.IDPipeline] || []).concat(st)));
				Object.keys(this.stagesByPipeline).forEach((k) => (this.stagesByPipeline[k] = sortStages(this.stagesByPipeline[k])));
				this.stageFilterList = this.stageList.map((s) => ({ Id: s.Id, Name: s.Name + (this.pipelineName(s.IDPipeline) ? ' · ' + this.pipelineName(s.IDPipeline) : '') }));
				super.preLoadData(event);
			})
			.catch(() => super.preLoadData(event));
	}

	/** Main list spinner ends here; row name enrichment is background (same pattern as hall loadLineCounts). */
	loadedData(event?: any) {
		super.loadedData(event);
		this.resolveNames()
			.catch(() => {})
			.then(() => {
				this.items = [...this.items];
			});
	}

	/** The list API returns ids only: load the missing customers, then put the customer, owner, service type icon, current stage and the stages of its pipeline in order (for the status bar) on each row. */
	private async resolveNames() {
		const ids = missingIds(this.items, 'IDContact', this.contactById);
		if (ids.length) {
			const result: any = await this.contactProvider.read({ Id: JSON.stringify(ids), Take: ids.length });
			Object.assign(this.contactById, indexById(result.data));
		}
		applyDealRowViews(this.items, {
			contactById: this.contactById,
			ownerById: this.ownerById,
			serviceTypeById: this.serviceTypeById,
			stageById: this.stageById,
			stagesByPipeline: this.stagesByPipeline,
		});
	}

	pipelineName(id: number): string {
		return this.pipelineById[id]?.Name || '';
	}

	serviceTypeName(id: number): string {
		return this.serviceTypeById[id]?.Name || '';
	}

	/** Click customer name → shared partner profile popover. */
	async openPartnerProfile(ev: Event, row: any) {
		ev?.preventDefault?.();
		ev?.stopPropagation?.();
		const contactId = row?.IDContact;
		if (!contactId) return;
		const cached = this.contactById[contactId];
		await this.partnerProfile.openCollapsed(ev, {
			contactId,
			contact: cached || { Id: contactId, Name: row?._Customer },
		});
	}

	/** Click stage bar → vertical step timeline (current stage only; no history). */
	async openStageTimeline(ev: Event, row: any) {
		ev?.preventDefault?.();
		ev?.stopPropagation?.();
		const steps = buildStageTimelineSteps(row?._Stages, row?.IDStage);
		if (!steps.length) {
			this.env.showMessage('No pipeline yet', 'warning');
			return;
		}
		const popover = await this.popoverCtrl.create({
			component: DealStageTimelinePopoverComponent,
			componentProps: {
				steps,
				title: this.pipelineName(row?.IDPipeline),
			},
			event: ev,
			cssClass: 'deal-stage-timeline-popover',
			dismissOnSelect: false,
		});
		await popover.present();
	}
}
