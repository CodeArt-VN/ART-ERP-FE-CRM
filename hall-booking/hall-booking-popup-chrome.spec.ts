import * as fs from 'fs';
import * as path from 'path';

/**
 * Popup header matches the shipment allocation sheet:
 * translucent + collapse="fade", so the bar has no background until scroll.
 */
describe('deal and hall-booking popup header chrome', () => {
	const pages = path.join(__dirname, '..');
	const files = [
		'deal-detail/modals/activity-modal.page.html',
		'deal-detail/modals/opp-contact-modal.page.html',
		'deal-detail/modals/stage-transition-modal.page.html',
		'deal-detail/modals/allocate-payment-modal.page.html',
		'deal-detail/modals/crm-contract-modal.page.html',
		'deal-detail/modals/change-pipeline-modal.page.html',
		'deal-detail/modals/crm-quotation-modal.page.html',
		'hall-booking/hall-book-modal.page.html',
		'hall-booking/hall-booking-list-modal.page.html',
		'hall-booking/hall-booking-filter-modal.page.html',
	];

	files.forEach((rel) => {
		it(`${rel} fades the header background on scroll`, () => {
			const html = fs.readFileSync(path.join(pages, rel), 'utf8');
			const header = html.match(/<ion-header\b[^>]*>/);
			expect(header).withContext(rel).not.toBeNull();
			expect(header[0]).toContain('[translucent]="true"');
			expect(header[0]).toContain('collapse="fade"');
		});
	});

	it('deal edit-info sheet fades the header the same way', () => {
		const html = fs.readFileSync(path.join(pages, 'deal-detail/deal-detail.page.html'), 'utf8');
		const modal = html.slice(html.indexOf('class="form-2columns"'));
		const header = modal.match(/<ion-header\b[^>]*>/);
		expect(header).not.toBeNull();
		expect(header[0]).toContain('[translucent]="true"');
		expect(header[0]).toContain('collapse="fade"');
	});
});
