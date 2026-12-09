import { Injectable } from '@angular/core';
import { CommonService, exService } from 'src/app/services/core/common.service';

/** OpportunityContact is CustomAPI-only (no GenCode provider). */
@Injectable({ providedIn: 'root' })
export class CRM_OpportunityContactService extends exService {
	constructor(public commonService: CommonService) {
		super('CRM_OpportunityContact', { name: 'CRM_OpportunityContact', value: { fields: [], cache: { enable: false } } }, commonService);
	}

	getList(query?: any) {
		return this.runAction('GET', '', query);
	}

	save(body: any) {
		return this.runAction('POST', '', body);
	}

	delete(id: number) {
		return this.commonService.connect('DELETE', 'CRM/OpportunityContact/' + id, null).toPromise();
	}
}