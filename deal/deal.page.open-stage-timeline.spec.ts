import { DealPage } from './deal.page';
import { DealStageTimelinePopoverComponent } from './deal-stage-timeline.popover';

describe('DealPage openStageTimeline', () => {
	function makePage(overrides: Partial<{ popoverCtrl: any; env: any; pipelineById: any }> = {}) {
		const popover = { present: jasmine.createSpy('present').and.resolveTo(undefined) };
		const popoverCtrl = {
			create: jasmine.createSpy('create').and.resolveTo(popover),
		};
		const env = {
			showMessage: jasmine.createSpy('showMessage'),
		};
		const page = Object.create(DealPage.prototype) as DealPage;
		(page as any).popoverCtrl = overrides.popoverCtrl || popoverCtrl;
		(page as any).env = overrides.env || env;
		(page as any).pipelineById = overrides.pipelineById || { 5: { Id: 5, Name: 'Wedding' } };
		return { page, popoverCtrl: (page as any).popoverCtrl, popover, env: (page as any).env };
	}

	it('opens timeline popover with steps for the row pipeline', async () => {
		const { page, popoverCtrl, popover } = makePage();
		const ev = { preventDefault: jasmine.createSpy('preventDefault'), stopPropagation: jasmine.createSpy('stopPropagation') };
		const row = {
			IDPipeline: 5,
			IDStage: 2,
			_Stages: [
				{ Id: 1, Name: 'Lead', Sort: 1, Color: 'primary' },
				{ Id: 2, Name: 'Quote', Sort: 2, Color: 'warning' },
			],
		};

		await page.openStageTimeline(ev as any, row);

		expect(ev.stopPropagation).toHaveBeenCalled();
		expect(popoverCtrl.create).toHaveBeenCalledWith(
			jasmine.objectContaining({
				component: DealStageTimelinePopoverComponent,
				cssClass: 'deal-stage-timeline-popover',
				componentProps: jasmine.objectContaining({
					title: 'Wedding',
					steps: jasmine.arrayContaining([
						jasmine.objectContaining({ Id: 1, isCurrent: false, color: 'primary' }),
						jasmine.objectContaining({ Id: 2, isCurrent: true, color: 'warning' }),
					]),
				}),
			})
		);
		expect(popover.present).toHaveBeenCalled();
	});

	it('warns and skips when the row has no stages', async () => {
		const { page, popoverCtrl, env } = makePage();
		await page.openStageTimeline({} as any, { IDPipeline: 5, _Stages: [] });
		expect(env.showMessage).toHaveBeenCalledWith('No pipeline yet', 'warning');
		expect(popoverCtrl.create).not.toHaveBeenCalled();
	});
});
