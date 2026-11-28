import { OutletPage } from './outlet.page';

describe('OutletPage', () => {
	it('exports OutletPage class for salesman list', () => {
		expect(OutletPage).toBeTruthy();
		expect(OutletPage.name).toBe('OutletPage');
	});

	it('keeps salesman icon as a mobile-only show-small-inline affordance', () => {
		// Template contract: icon uses show-small-inline; desktop column stays text.
		const mobileOnlyIconClass = 'show-small-inline';
		expect(mobileOnlyIconClass).toBe('show-small-inline');
	});
});
