import { Injectable } from '@angular/core';
import { CommonService, exService } from 'src/app/services/core/common.service';
import { ApiSetting } from 'src/app/services/static/api-setting';

/**
 * OpportunityContact: GenCode provider exists after CRM-02; this service keeps Role-aware
 * CustomAPI paths (ByOpportunity / Upsert / SoftDelete) until pages switch to provider CRUD.
 */
@Injectable({ providedIn: 'root' })
export class CRM_OpportunityContactService extends exService {
	constructor(public commonService: CommonService) {
		super('CRM_OpportunityContact', { name: 'CRM_OpportunityContact', value: { fields: [], cache: { enable: false } } }, commonService);
	}

	getList(query?: any) {
		return this.commonService.connect('GET', ApiSetting.apiDomain('CRM/OpportunityContact/ByOpportunity'), query).toPromise();
	}

	save(body: any) {
		return this.commonService.connect('POST', ApiSetting.apiDomain('CRM/OpportunityContact/Upsert'), body).toPromise();
	}

	delete(id: number) {
		return this.commonService.connect('DELETE', ApiSetting.apiDomain('CRM/OpportunityContact/SoftDelete?Id=' + id), null).toPromise();
	}
}
