import { Injectable } from '@angular/core';
import { CRM_PolLoyaltyProvider } from 'src/app/services/static/services.service';

@Injectable({ providedIn: 'root' })
export class CRM_PolLoyaltyService extends CRM_PolLoyaltyProvider {
	changeStatus(postDTO: { Ids: number[]; Status: any }) {
		return this.runAction('POST', 'ChangeStatus/', postDTO);
	}
}