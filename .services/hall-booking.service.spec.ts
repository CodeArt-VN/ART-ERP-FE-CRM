import { CRM_HallBookingService } from './hall-booking.service';

describe('CRM_HallBookingService', () => {
	it('getCalendar delegates to runAction', async () => {
		const svc = Object.create(CRM_HallBookingService.prototype) as CRM_HallBookingService;
		spyOn(svc, 'runAction').and.returnValue(Promise.resolve({ ActiveBookings: [] }));

		await svc.getCalendar({ From: 'a' });

		expect(svc.runAction).toHaveBeenCalledWith('GET', 'Calendar', { From: 'a' });
	});

	it('cancelBooking posts Cancel', async () => {
		const svc = Object.create(CRM_HallBookingService.prototype) as CRM_HallBookingService;
		spyOn(svc, 'runAction').and.returnValue(Promise.resolve({ Success: true }));

		await svc.cancelBooking({ Id: 3 });

		expect(svc.runAction).toHaveBeenCalledWith('POST', 'Cancel', { Id: 3 });
	});
});