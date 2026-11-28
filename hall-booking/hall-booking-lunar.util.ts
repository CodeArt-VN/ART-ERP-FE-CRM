/** Solar → Vietnamese âm lịch label for hall booking headers. */

import { Solar } from 'lunar-javascript';
import { pad2 } from './hall-booking.util';

/**
 * Lunar day/month as `dd/MM`. Leap month → `dd/MM+` (tháng nhuận).
 */
export function toLunarBracketLabel(d: Date | string | null | undefined): string {
	const x = d instanceof Date ? d : d ? new Date(d) : null;
	if (!x || Number.isNaN(x.getTime())) return '';
	try {
		const lunar = Solar.fromYmd(x.getFullYear(), x.getMonth() + 1, x.getDate()).getLunar();
		const day = Number(lunar.getDay());
		const monthRaw = Number(lunar.getMonth());
		if (!Number.isFinite(day) || !Number.isFinite(monthRaw) || monthRaw === 0) return '';
		const leap = monthRaw < 0;
		const month = Math.abs(monthRaw);
		return `${pad2(day)}/${pad2(month)}${leap ? '+' : ''}`;
	} catch {
		return '';
	}
}

/** `<small class="lunar-date">dd/MM</small>` for FullCalendar slot headers. */
export function createLunarDateElement(d: Date | string | null | undefined): HTMLElement | null {
	const text = toLunarBracketLabel(d);
	if (!text) return null;
	const el = document.createElement('small');
	el.className = 'lunar-date';
	el.textContent = text;
	return el;
}
