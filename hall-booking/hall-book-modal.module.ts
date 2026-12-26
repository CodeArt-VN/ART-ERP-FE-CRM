import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { IonicStandaloneModule } from '@app/ionic-standalone';
import { ShareModule } from 'src/app/share.module';
import { HallBookModalPage } from './hall-book-modal.page';

@NgModule({
	imports: [CommonModule, FormsModule, ReactiveFormsModule, IonicStandaloneModule, ShareModule],
	declarations: [HallBookModalPage],
	exports: [HallBookModalPage],
})
export class HallBookModalModule {}
