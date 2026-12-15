import { Component } from '@angular/core';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ShareModule } from 'src/app/share.module';

/**
 * DOM contract: event / + / hall subtotal share top+center chrome on both table variants.
 * Styles mirrored from hall-booking.page.scss (shared .hall-ledger-table rules).
 */
@Component({
	standalone: false,
	template: `
		<style>
			:host ::ng-deep app-data-table.hall-ledger-table {
				.row.header .hall-ledger-hall-col {
					justify-content: center;
					text-align: center;
				}
				.hall-ledger-hall-col .cell {
					align-items: flex-start;
					justify-content: center;
				}
				.hall-ledger-cell {
					display: flex;
					flex-direction: column;
					align-items: center;
					width: 100%;
					text-align: center;
				}
				.hall-ledger-cell p {
					display: flex;
					justify-content: center;
					width: 100%;
					margin: 0;
				}
				.hall-ledger-empty {
					display: inline-block;
				}
				.hall-ledger-hall-col .hall-ledger-subtotal-num {
					text-align: center;
					width: 100%;
				}
				.hall-ledger-cell .hall-ledger-event {
					display: block;
					margin: 0 auto;
					max-width: 100%;
				}
				.hall-ledger-cell.hall-grid-select {
					outline: 1px solid rgba(56, 128, 255, 0.35);
				}
			}
		</style>
		<app-data-table class="box-shadow hall-ledger-table hall-cal-v2-table" [rows]="calRows" [trackBy]="'Id'" [showSpinner]="false" [showFilter]="false" [isQueryLocalOnly]="true" [mobileFilter]="false" [virtualScroll]="false">
			<datatable-column class="col-name hall-ledger-hall-col" name="Slot" property="slot" [canFilter]="false" [canSort]="false" [minWidth]="140">
				<ng-template let-i="row" datatable-cell-template>
					@if (i.isGroup) {
					<div class="hall-ledger-subtotal-num">{{ i.slot }}</div>
					} @if (!i.isGroup) {
					<div class="hall-ledger-cell" [class.hall-grid-select]="i.select" [attr.data-hall-grid-row]="0" [attr.data-hall-grid-col]="0">
						@if (!i.events?.length) {
						<p><span class="hall-ledger-empty">+</span></p>
						} @for (e of i.events; track e) {
						<p><span class="hall-ledger-event">{{ e }}</span></p>
						}
					</div>
					}
				</ng-template>
			</datatable-column>
		</app-data-table>
		<app-data-table class="box-shadow hall-ledger-table" [rows]="ledRows" [trackBy]="'Id'" [showSpinner]="false" [showFilter]="false" [isQueryLocalOnly]="true" [mobileFilter]="false" [virtualScroll]="false">
			<datatable-column class="col-name hall-ledger-hall-col" name="Crystal" property="slot" [canFilter]="false" [canSort]="false" [minWidth]="140">
				<ng-template let-i="row" datatable-cell-template>
					@if (i.isSubtotal) {
					<div class="hall-ledger-subtotal-num">{{ i.slot }}</div>
					} @if (!i.isSubtotal) {
					<div class="hall-ledger-cell">
						<p><span class="hall-ledger-empty">+</span></p>
					</div>
					}
				</ng-template>
			</datatable-column>
		</app-data-table>
	`,
})
class HallGridAlignHostComponent {
	calRows = [
		{ Id: 'g', isGroup: true, slot: '2' },
		{ Id: 'h', isGroup: false, events: ['10-14h'], select: true, slot: '' },
		{ Id: 'e', isGroup: false, events: [], select: false, slot: '' },
	];
	ledRows = [
		{ Id: 'd', isSubtotal: false, slot: '' },
		{ Id: 's', isSubtotal: true, slot: '3' },
	];
}

describe('hall-booking grid align DOM', () => {
	let fixture: ComponentFixture<HallGridAlignHostComponent>;

	beforeEach(waitForAsync(() => {
		TestBed.configureTestingModule({
			declarations: [HallGridAlignHostComponent],
			imports: [ShareModule],
		}).compileComponents();
	}));

	beforeEach(() => {
		fixture = TestBed.createComponent(HallGridAlignHostComponent);
		fixture.detectChanges();
	});

	it('centers + / event / hall subtotal on cal-v2 + ledger tables', () => {
		const root = fixture.nativeElement as HTMLElement;
		const empty = root.querySelector('.hall-cal-v2-table .hall-ledger-empty') as HTMLElement;
		const event = root.querySelector('.hall-cal-v2-table .hall-ledger-event') as HTMLElement;
		const groupNum = root.querySelector('.hall-cal-v2-table .hall-ledger-subtotal-num') as HTMLElement;
		const ledEmpty = root.querySelector('.hall-ledger-table:not(.hall-cal-v2-table) .hall-ledger-empty') as HTMLElement;
		const ledNum = root.querySelector('.hall-ledger-table:not(.hall-cal-v2-table) .hall-ledger-subtotal-num') as HTMLElement;
		expect(empty).toBeTruthy();
		expect(event).toBeTruthy();
		expect(getComputedStyle(empty.closest('.hall-ledger-cell')!).textAlign).toBe('center');
		expect(getComputedStyle(event.closest('.hall-ledger-cell')!).alignItems).toBe('center');
		expect(getComputedStyle(groupNum).textAlign).toBe('center');
		expect(getComputedStyle(ledEmpty.closest('.hall-ledger-cell')!).textAlign).toBe('center');
		expect(getComputedStyle(ledNum).textAlign).toBe('center');
		const selected = root.querySelector('.hall-ledger-cell.hall-grid-select');
		expect(selected).toBeTruthy();
		expect(fixture.debugElement.queryAll(By.css('[data-hall-grid-row]')).length).toBeGreaterThan(0);
		const ledHeader = root.querySelector(
			'.hall-ledger-table:not(.hall-cal-v2-table) .row.header .hall-ledger-hall-col'
		) as HTMLElement;
		expect(ledHeader).toBeTruthy();
		expect(getComputedStyle(ledHeader).textAlign).toBe('center');
		expect(getComputedStyle(ledHeader).justifyContent).toBe('center');
	});
});
