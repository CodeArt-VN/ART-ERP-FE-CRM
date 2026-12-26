import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Routes, RouterModule } from '@angular/router';
import { IonicStandaloneModule } from '@app/ionic-standalone';
import { ShareModule } from 'src/app/share.module';
import { DealDetailPage } from './deal-detail.page';
import { StageTransitionModalPage } from './modals/stage-transition-modal.page';
import { ChangePipelineModalPage } from './modals/change-pipeline-modal.page';
import { CrmQuotationModalPage } from './modals/crm-quotation-modal.page';
import { CrmContractModalPage } from './modals/crm-contract-modal.page';
import { ActivityModalPage } from './modals/activity-modal.page';
import { OppContactModalPage } from './modals/opp-contact-modal.page';
import { AllocatePaymentModalPage } from './modals/allocate-payment-modal.page';
import { ContractClauseService } from 'src/app/services/crm/contract-clause.service';

const routes: Routes = [
	{
		path: '',
		component: DealDetailPage,
	},
];

@NgModule({
	imports: [CommonModule, FormsModule, IonicStandaloneModule, ReactiveFormsModule, ShareModule, RouterModule.forChild(routes)],
	declarations: [
		DealDetailPage,
		StageTransitionModalPage,
		ChangePipelineModalPage,
		CrmQuotationModalPage,
		CrmContractModalPage,
		ActivityModalPage,
		OppContactModalPage,
		AllocatePaymentModalPage,
	],
	providers: [ContractClauseService],
})
export class DealDetailPageModule {}
