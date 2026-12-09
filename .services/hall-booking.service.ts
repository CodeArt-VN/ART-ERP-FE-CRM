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
}