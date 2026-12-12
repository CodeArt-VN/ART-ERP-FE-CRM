import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { PopoverController } from '@ionic/angular/lazy';
import { StageTimelineStep } from './deal-list.util';

@Component({
	selector: 'app-deal-stage-timeline-popover',
	templateUrl: 'deal-stage-timeline.popover.html',
	styleUrls: ['deal-stage-timeline.popover.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class DealStageTimelinePopoverComponent {
	@Input() steps: StageTimelineStep[] = [];
	@Input() title = '';

	constructor(private popoverCtrl: PopoverController) {}

	dismiss(): void {
		this.popoverCtrl.dismiss(null, 'close');
	}
}
