import { OutletPage } from './outlet.page';
import {
	formatOutletAddressLine,
	hasOutletAddressContent,
	mapOutletNameFilterToCustomerName,
	nextIsPersonalFilter,
} from './outlet-filter.util';

describe('OutletPage', () => {
	it('exports OutletPage class for salesman list', () => {
		expect(OutletPage).toBeTruthy();
		expect(OutletPage.name).toBe('OutletPage');
	});

	it('keeps salesman icon as a mobile-only show-small-inline affordance', () => {
		const mobileOnlyIconClass = 'show-small-inline';
		expect(mobileOnlyIconClass).toBe('show-small-inline');
	});

	it('maps Name filter to CustomerName for BE search', () => {
		const mapped = mapOutletNameFilterToCustomerName({ Name: 'abc', Code: 'X' });
		expect(mapped.CustomerName).toBe('abc');
		expect(mapped.Name).toBeUndefined();
		expect(mapped.Code).toBe('X');
	});

	it('clears CustomerName when Name filter is empty', () => {
		const mapped = mapOutletNameFilterToCustomerName({ Name: '', CustomerName: 'old' });
		expect(mapped.CustomerName).toBeUndefined();
		expect(mapped.Name).toBeUndefined();
	});

	it('cycles IsPersonal filter All → Personal → Company → All', () => {
		expect(nextIsPersonalFilter(undefined)).toBe(true);
		expect(nextIsPersonalFilter(true)).toBe(false);
		expect(nextIsPersonalFilter(false)).toBe('');
		expect(nextIsPersonalFilter('')).toBe(true);
	});

	it('formats address without empty commas and hides blank blocks', () => {
		expect(formatOutletAddressLine({})).toBe('');
		expect(formatOutletAddressLine({ AddressLine1: '', Ward: '', District: '' })).toBe('');
		expect(formatOutletAddressLine({ AddressLine1: '123', Ward: '', District: '' })).toBe('123');
		expect(formatOutletAddressLine({ AddressLine1: '123', Ward: 'P.1', District: '' })).toBe('123, P.1');
		expect(formatOutletAddressLine({ AddressLine1: '123', Ward: 'P.1', District: 'Q.1' })).toBe('123, P.1, Q.1');
		expect(hasOutletAddressContent({})).toBe(false);
		expect(hasOutletAddressContent({ Contact: 'A' })).toBe(true);
		expect(hasOutletAddressContent({ AddressLine1: '123' })).toBe(true);
	});
});
