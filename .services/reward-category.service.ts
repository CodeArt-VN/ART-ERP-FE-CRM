import { Injectable } from '@angular/core';
import { CRM_RewardCategoryProvider } from 'src/app/services/static/services.service';

@Injectable({ providedIn: 'root' })
export class CRM_RewardCategoryService extends CRM_RewardCategoryProvider {
	uploadCategoryImage(file: File) {
		return this.commonService.upload(
			{
				method: 'UPLOAD',
				url: () => 'CRM/Reward/UploadImage/RewardCategory',
			},
			file
		);
	}
}