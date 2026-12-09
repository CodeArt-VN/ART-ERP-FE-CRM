import { Injectable } from '@angular/core';
import { CRM_RewardProvider } from 'src/app/services/static/services.service';

@Injectable({ providedIn: 'root' })
export class CRM_RewardService extends CRM_RewardProvider {
	uploadRewardImage(file: File) {
		return this.commonService.upload(
			{
				method: 'UPLOAD',
				url: () => 'CRM/Reward/UploadImage/Reward',
			},
			file
		);
	}
}