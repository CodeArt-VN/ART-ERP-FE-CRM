import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { IonicStandaloneModule } from '@app/ionic-standalone';
import { ShareModule } from 'src/app/share.module';
import { HallBookingListModalPage } from './hall-booking-list-modal.page';

@NgModule({
	imports: [CommonModule, FormsModule, ReactiveFormsModule, IonicStandaloneModule, ShareModule],
	declarations: [HallBookingListModalPage],
	exports: [HallBookingListModalPage],
})
export class HallBookingListModalModule {}
