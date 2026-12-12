import { IonicModule } from '@ionic/angular/lazy';
import { RouterModule } from '@angular/router';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DealPage } from './deal.page';
import { DealStageTimelinePopoverComponent } from './deal-stage-timeline.popover';
import { ShareModule } from 'src/app/share.module';

@NgModule({
	imports: [IonicModule, CommonModule, FormsModule, ShareModule, RouterModule.forChild([{ path: '', component: DealPage }])],
	declarations: [DealPage, DealStageTimelinePopoverComponent],
})
export class DealPageModule {}
