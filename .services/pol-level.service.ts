import { Injectable } from '@angular/core';
import { CommonService } from 'src/app/services/core/common.service';

@Injectable({ providedIn: 'root' })
export class CRM_PolLevelService {
	constructor(public commonService: CommonService) {}

	uploadImage(file: File) {
		return this.commonService.upload(
			{
				method: 'UPLOAD',
				url: () => 'CRM/PolLevel/UploadImage/',
			},
			file
		);
	}
}