import * as fs from 'fs';
import * as path from 'path';

/**
 * Layout contract for the deal list card (HTML order + bold target).
 * Pure file assert so it runs without the broken global Karma compile of legacy WMS specs.
 */
describe('deal.page.html layout', () => {
	const html = fs.readFileSync(path.join(__dirname, 'deal.page.html'), 'utf8');
	const scss = fs.readFileSync(path.join(__dirname, 'deal.page.scss'), 'utf8');

	it('puts status chip after deal name, not after customer', () => {
		const customer = html.indexOf('class="col-name col-customer"');
		const deal = html.indexOf('class="col-name col-deal"');
		const status = html.indexOf('class="col-chip col-status-chip"');
		expect(customer).toBeGreaterThan(-1);
		expect(deal).toBeGreaterThan(customer);
		expect(status).toBeGreaterThan(deal);
	});

	it('bolds the deal name and leaves the customer name unbolded', () => {
		const customerBlock = html.slice(html.indexOf('col-customer'), html.indexOf('col-deal'));
		const dealBlock = html.slice(html.indexOf('col-deal'), html.indexOf('col-status-chip'));
		expect(customerBlock).not.toMatch(/class="[^"]*\bbold\b/);
		expect(dealBlock).toMatch(/class="[^"]*\bbold\b/);
	});

	it('shows a customer type icon driven by IsPersonal before the customer name', () => {
		const customerBlock = html.slice(html.indexOf('col-customer'), html.indexOf('col-deal'));
		expect(customerBlock).toContain("_CustomerIsPersonal ? 'person-outline' : 'business-outline'");
		expect(customerBlock.indexOf('customer-type-icon')).toBeLessThan(customerBlock.indexOf('{{ i._Customer }}'));
	});

	it('puts chip spacing on ion-chip, not on empty float cells', () => {
		expect(scss).toMatch(/\.col-chip[\s\S]*?ion-chip\s*\{\s*margin:\s*0 6px 2px 0;/);
		expect(scss).toMatch(/\.col-id,\s*\n\s*\.col-chip[\s\S]*?\{\s*[\s\S]*?margin:\s*0;/);
	});
});
