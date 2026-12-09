import { Injectable } from '@angular/core';
import { CRM_MembershipLoyaltyProvider } from 'src/app/services/static/services.service';

@Injectable({ providedIn: 'root' })
export class CRM_MembershipLoyaltyService extends CRM_MembershipLoyaltyProvider {
	levelEvaluation(postDTO: any) {
		return this.commonService.connect('POST', 'CRM/MembershipLoyalty/LevelEvaluation', postDTO).toPromise();
	}
}