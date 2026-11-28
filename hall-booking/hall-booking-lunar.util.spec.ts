import { toLunarBracketLabel } from './hall-booking-lunar.util';

describe('hall-booking-lunar.util', () => {
	it('toLunarBracketLabel formats dd/MM for a known solar date', () => {
		// 2026-11-25 → âm lịch 17/10 (lunar-javascript)
		expect(toLunarBracketLabel(new Date(2026, 10, 25))).toBe('17/10');
	});

	it('toLunarBracketLabel returns empty for invalid', () => {
		expect(toLunarBracketLabel(null)).toBe('');
		expect(toLunarBracketLabel('')).toBe('');
	});
});
