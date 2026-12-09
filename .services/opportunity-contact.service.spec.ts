import { CRM_OpportunityContactService } from './opportunity-contact.service';

describe('CRM_OpportunityContactService', () => {
	it('getList uses CRM/OpportunityContact', async () => {
		const svc = Object.create(CRM_OpportunityContactService.prototype) as CRM_OpportunityContactService;
		spyOn(svc, 'runAction').and.returnValue(Promise.resolve([]));

		await svc.getList({ IDOpportunity: 1 });

		expect(svc.runAction).toHaveBeenCalledWith('GET', '', { IDOpportunity: 1 });
	});
});