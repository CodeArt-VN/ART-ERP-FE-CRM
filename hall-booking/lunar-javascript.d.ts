declare module 'lunar-javascript' {
	export class Solar {
		static fromYmd(year: number, month: number, day: number): Solar;
		getLunar(): Lunar;
	}

	export class Lunar {
		getDay(): number;
		/** Negative when leap month (tháng nhuận). */
		getMonth(): number;
	}
}
