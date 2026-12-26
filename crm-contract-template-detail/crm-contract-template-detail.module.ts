import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Routes, RouterModule } from '@angular/router';
import { IonicStandaloneModule } from '@app/ionic-standalone';
import { ShareModule } from 'src/app/share.module';
import { CrmContractTemplateDetailPage } from './crm-contract-template-detail.page';
import { TemplateComposeModalPage } from './modals/template-compose-modal.page';
import { TemplateClauseComposeModalPage } from './modals/template-clause-compose-modal.page';
import { TemplateClauseAddModalPage } from './modals/template-clause-add-modal.page';
import { TemplateMetadataModalPage } from './modals/template-metadata-modal.page';

const routes: Routes = [
	{
		path: '',
		component: CrmContractTemplateDetailPage,
	},
];

@NgModule({
	imports: [CommonModule, FormsModule, IonicStandaloneModule, ReactiveFormsModule, ShareModule, RouterModule.forChild(routes)],
	declarations: [CrmContractTemplateDetailPage, TemplateMetadataModalPage, TemplateComposeModalPage, TemplateClauseComposeModalPage, TemplateClauseAddModalPage],
})
export class CrmContractTemplateDetailPageModule {}
