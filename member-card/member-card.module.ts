import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular/lazy';

import { ShareModule } from 'src/app/share.module';
import { MemberCardPage } from './member-card.page';
import { WriteNfcModalPageModule } from './write-nfc-modal/write-nfc-modal.module';

@NgModule({
	imports: [IonicModule, CommonModule, FormsModule, ShareModule,WriteNfcModalPageModule, RouterModule.forChild([{ path: '', component: MemberCardPage }])],
	declarations: [MemberCardPage],
})
export class MemberCardPageModule {}
