import { Injectable } from '@angular/core';
import { CRM_OpportunityProvider } from 'src/app/services/static/services.service';

@Injectable({ providedIn: 'root' })
export class CRM_OpportunityService extends CRM_OpportunityProvider {
	moveStage(body: any) {
		return this.runAction('POST', 'MoveStage', body);
	}

	connectRelative(method: string, path: string, data?: any) {
		return this.commonService.connect(method, path, data).toPromise();
	}
}
