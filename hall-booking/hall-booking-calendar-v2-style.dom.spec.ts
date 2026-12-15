import { Component } from '@angular/core';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ShareModule } from 'src/app/share.module';
import { buildCalV2Columns, calV2SlotColClass } from './hall-booking-calendar-v2.util';

/**
 * DOM proof: weekend/today classes must land on datatable `.cell` via `@Input() class`,
 * not only on `<datatable-column>` host `[class.x]` bindings.
 */
@Component({
	standalone: false,
	template: `
		<style>
			:host {
				--table-header-background-rgb: 248, 249, 251;
				--ion-color-danger: #eb445a;
			}
			:host ::ng-deep app-data-table.hall-cal-v2-table .row.header .hall-ledger-hall-col.hall-ledger-weekend,
			:host ::ng-deep app-data-table.hall-cal-v2-table .row:not(.header) .hall-ledger-hall-col.hall-ledger-weekend {
				background-color: color-mix(in srgb, var(--ion-color-warning, #ffc409) 6%, rgb(255, 255, 255) 94%);
			}
			:host ::ng-deep app-data-table.hall-cal-v2-table .row.header .hall-ledger-hall-col.hall-ledger-today,
			:host ::ng-deep app-data-table.hall-cal-v2-table .row:not(.header) .hall-ledger-hall-col.hall-ledger-today {
				box-shadow: inset 1px 0 0 0 var(--ion-color-danger);
			}
			:host ::ng-deep app-data-table.hall-cal-v2-table .hall-ledger-hall-col {
				flex: 0 0 140px;
				min-width: 140px;
				max-width: 180px;
			}
		</style>
		<app-data-table class="box-shadow hall-ledger-table hall-cal-v2-table" [rows]="rows" [trackBy]="'Id'" [showSpinner]="false" [showFilter]="false" [isQueryLocalOnly]="true" [mobileFilter]="false" [virtualScroll]="false">
			@for (col of columns; track col.Id) {
			<datatable-column [class]="calV2SlotColClass(col)" [name]="col.label" [property]="col.property" [canFilter]="false" [canSort]="false" [minWidth]="140">
				<ng-template datatable-header-template>
					<span class="hall-ledger-date" [class.hall-ledger-weekend]="col.isWeekend" [class.hall-ledger-today]="col.isToday">{{ col.label }}</span>
				</ng-template>
				<ng-template let-i="row" datatable-cell-template>
					<span>{{ i[col.property] || '+' }}</span>
				</ng-template>
			</datatable-column>
			}
		</app-data-table>
	`,
})
class HallCalV2StyleHostComponent {
	calV2SlotColClass = calV2SlotColClass;
	columns = buildCalV2Columns(new Date(2026, 11, 15), 'week', 1); // week of Mon 15 Dec 2026
	rows = [{ Id: 'h1', Name: 'Hall', ...Object.fromEntries(this.columns.map((c) => [c.property, c.isWeekend ? 'W' : c.isToday ? 'T' : ''])) }];
}

describe('hall-booking calendar-v2 style DOM (mock datatable)', () => {
	let fixture: ComponentFixture<HallCalV2StyleHostComponent>;

	beforeEach(waitForAsync(() => {
		TestBed.configureTestingModule({
			declarations: [HallCalV2StyleHostComponent],
			imports: [ShareModule],
		}).compileComponents();
	}));

	beforeEach(() => {
		fixture = TestBed.createComponent(HallCalV2StyleHostComponent);
		fixture.detectChanges();
	});

	it('puts hall-ledger-weekend / hall-ledger-today on header .cell (column.class path)', () => {
		const weekendCells = fixture.debugElement.queryAll(By.css('datatable-header-cell.hall-ledger-weekend, .cell.hall-ledger-weekend'));
		const todayCells = fixture.debugElement.queryAll(By.css('datatable-header-cell.hall-ledger-today, .cell.hall-ledger-today'));
		expect(weekendCells.length).toBeGreaterThanOrEqual(2); // Sat + Sun header (+ body)
		expect(todayCells.length).toBeGreaterThanOrEqual(1);
		const sat = weekendCells[0].nativeElement as HTMLElement;
		expect(sat.className).toContain('hall-ledger-hall-col');
		expect(sat.className).not.toContain('hall-cal-v2-slot');
	});

	it('weekend/today cells keep hall-ledger-hall-col width class (140px contract)', () => {
		const weekendEl = (fixture.nativeElement as HTMLElement).querySelector('.hall-ledger-hall-col.hall-ledger-weekend') as HTMLElement;
		const todayEl = (fixture.nativeElement as HTMLElement).querySelector('.hall-ledger-hall-col.hall-ledger-today') as HTMLElement;
		expect(weekendEl.classList.contains('hall-ledger-hall-col')).toBe(true);
		expect(todayEl.classList.contains('hall-ledger-hall-col')).toBe(true);
		// Visual paint is asserted via CDP mock proof + page SCSS; here we lock the class contract.
	});
});
