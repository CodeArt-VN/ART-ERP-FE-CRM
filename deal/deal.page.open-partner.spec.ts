import { PartnerProfileService } from 'src/app/components/partner-profile/partner-profile.service';
import { DealPage } from './deal.page';

describe('DealPage openPartnerProfile', () => {
	it('opens collapsed partner profile with contactId and cached contact', async () => {
		const partnerProfile = {
			openCollapsed: jasmine.createSpy('openCollapsed').and.resolveTo(undefined),
		};
		const page = Object.create(DealPage.prototype) as DealPage;
		(page as any).partnerProfile = partnerProfile as unknown as PartnerProfileService;
		(page as any).contactById = {
			9: { Id: 9, Name: 'Nordicsoft', Email: 'a@b.c' },
		};

		const ev = { preventDefault: jasmine.createSpy('preventDefault'), stopPropagation: jasmine.createSpy('stopPropagation') };
		await page.openPartnerProfile(ev as any, { IDContact: 9, _Customer: 'Nordicsoft' });

		expect(ev.preventDefault).toHaveBeenCalled();
		expect(partnerProfile.openCollapsed).toHaveBeenCalledWith(
			ev,
			jasmine.objectContaining({
				contactId: 9,
				contact: jasmine.objectContaining({ Id: 9, Name: 'Nordicsoft' }),
			})
		);
	});

	it('skips when row has no IDContact', async () => {
		const partnerProfile = {
			openCollapsed: jasmine.createSpy('openCollapsed').and.resolveTo(undefined),
		};
		const page = Object.create(DealPage.prototype) as DealPage;
		(page as any).partnerProfile = partnerProfile as unknown as PartnerProfileService;
		(page as any).contactById = {};

		await page.openPartnerProfile({} as any, { _Customer: 'X' });
		expect(partnerProfile.openCollapsed).not.toHaveBeenCalled();
	});
});
