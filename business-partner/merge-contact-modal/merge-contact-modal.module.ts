import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { IonicStandaloneModule } from '@app/ionic-standalone';
import { ShareModule } from 'src/app/share.module';
import { MergeContactModalComponent } from './merge-contact-modal.component';

@NgModule({
	imports: [IonicStandaloneModule, CommonModule, FormsModule, ReactiveFormsModule, ShareModule],
	declarations: [MergeContactModalComponent],
	exports: [MergeContactModalComponent],
})
export class MergeContactModalModule {}
