import { Injectable } from '@angular/core';
import { CRM_BrandProvider } from 'src/app/services/static/services.service';

@Injectable({ providedIn: 'root' })
export class CRM_BrandService extends CRM_BrandProvider {
	uploadImage(file: File) {
		return this.commonService.upload(
			{
				method: 'UPLOAD',
				url: () => 'CRM/Brand/UploadImage/',
			},
			file
		);
	}

	optionsByBrand(brandId: number) {
		return this.commonService.connect('GET', 'CRM/PolLevelGroupBrand/OptionsByBrand/' + brandId, null).toPromise();
	}

	setByBrand(body: any) {
		return this.commonService.connect('POST', 'CRM/PolLevelGroupBrand/SetByBrand', body).toPromise();
	}
}