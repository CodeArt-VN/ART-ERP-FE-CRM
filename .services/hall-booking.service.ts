import { Injectable } from '@angular/core';
import { CRM_HallBookingProvider } from 'src/app/services/static/services.service';

@Injectable({ providedIn: 'root' })
export class CRM_HallBookingService extends CRM_HallBookingProvider {
	getAvailability(query?: any) {
		return this.runAction('GET', 'Availability', query);
	}

	getCalendar(query?: any) {
		return this.runAction('GET', 'Calendar', query);
	}

	getByOpportunity(query: any) {
		return this.runAction('GET', 'ByOpportunity', query);
	}

	book(body: any) {
		return this.runAction('POST', 'Book', body);
	}

	confirm(body: any) {
		return this.runAction('POST', 'Confirm', body);
	}

	cancelBooking(body: any) {
		return this.runAction('POST', 'Cancel', body);
	}

	extendHold(body: any) {
		return this.runAction('POST', 'ExtendHold', body);
	}

	/**
	 * HallBooking Cancel API expects `{ Id }` (not GenCode `{ Ids }`).
	 * PageBase.cancel → pageProvider.cancel(selectedItems).
	 */
	cancel(items: any) {
		const list = Array.isArray(items) ? items : items ? [items] : [];
		const ids = list.map((i) => Number(i?.Id ?? i)).filter((id) => Number.isFinite(id) && id > 0);
		if (!ids.length) return Promise.reject('It looks like there is nothings to cancel!');
		return Promise.all(ids.map((Id) => this.cancelBooking({ Id })));
	}

	/**
	 * Soft-delete via SoftDelete (CRM hub sync). GenCode DELETE does not notify bizCRM.
	 */
	delete(items: any) {
		const list = Array.isArray(items) ? items : items ? [items] : [];
		const Ids = list.map((i) => Number(i?.Id ?? i)).filter((id) => Number.isFinite(id) && id > 0);
		if (!Ids.length) return Promise.reject('It looks like there is nothings to delete!');
		return this.runAction('POST', 'SoftDelete', { Ids });
	}
}
