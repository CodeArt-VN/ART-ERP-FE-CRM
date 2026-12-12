import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Routes, RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular/lazy';
import { ShareModule } from 'src/app/share.module';
import { LevelPolicyGroupDetailPage } from './level-policy-group-detail.page';

const routes: Routes = [
	{
		path: '',
		component: LevelPolicyGroupDetailPage,
	},
];

@NgModule({
	imports: [CommonModule, FormsModule, IonicModule, ReactiveFormsModule, ShareModule, RouterModule.forChild(routes)],
	declarations: [LevelPolicyGroupDetailPage],
})
export class LevelPolicyGroupDetailPageModule {}
