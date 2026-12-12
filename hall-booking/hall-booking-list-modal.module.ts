import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular/lazy';
import { ShareModule } from 'src/app/share.module';
import { HallBookingListModalPage } from './hall-booking-list-modal.page';

@NgModule({
	imports: [CommonModule, FormsModule, ReactiveFormsModule, IonicModule, ShareModule],
	declarations: [HallBookingListModalPage],
	exports: [HallBookingListModalPage],
})
export class HallBookingListModalModule {}
