import { applyDealRowViews, buildStageTimelineSteps, customerTypeIcon, daysInStage, indexById, isOverdue, missingIds, dealStatus, sortStages, serviceTypeIcon } from './deal-list.util';

describe('deal-list.util', () => {
	const now = new Date(2026, 10, 19, 15, 0, 0);

	describe('dealStatus', () => {
		it('open deal is primary', () => {
			expect(dealStatus({ IsClosed: false })).toEqual({ label: 'Open', color: 'primary' });
		});
		it('lost deal is danger', () => {
			expect(dealStatus({ IsClosed: true, ClosedType: 'Lost' })).toEqual({ label: 'Lost', color: 'danger' });
		});
		it('completed deal reuses the Done key', () => {
			expect(dealStatus({ IsClosed: true, ClosedType: 'Completed' })).toEqual({ label: 'Done', color: 'success' });
		});
		it('manual close is warning', () => {
			expect(dealStatus({ IsClosed: true, ClosedType: 'Manual' })).toEqual({ label: 'Closed manually', color: 'warning' });
		});
		it('unknown closed type keeps its text', () => {
			expect(dealStatus({ IsClosed: true, ClosedType: 'Other' }).label).toBe('Other');
			expect(dealStatus({ IsClosed: true }).label).toBe('Closed');
		});
	});

	describe('daysInStage', () => {
		it('counts whole days for an open deal', () => {
			expect(daysInStage({ IsClosed: false, StageChangedDate: new Date(2026, 10, 14, 20, 0, 0) }, now)).toBe(4);
		});
		it('is 0 on the same day and never negative', () => {
			expect(daysInStage({ StageChangedDate: new Date(2026, 10, 19, 1, 0, 0) }, now)).toBe(0);
			expect(daysInStage({ StageChangedDate: new Date(2026, 10, 25) }, now)).toBe(0);
		});
		it('is null for a closed deal or a missing / invalid date', () => {
			expect(daysInStage({ IsClosed: true, StageChangedDate: new Date(2026, 10, 1) }, now)).toBeNull();
			expect(daysInStage({ IsClosed: false }, now)).toBeNull();
			expect(daysInStage({ StageChangedDate: 'abc' }, now)).toBeNull();
		});
	});

	describe('isOverdue', () => {
		it('open deal with a past event date is overdue', () => {
			expect(isOverdue({ IsClosed: false, EventDate: new Date(2026, 10, 18, 23, 0, 0) }, now)).toBeTrue();
		});
		it('an event today or later is not overdue', () => {
			expect(isOverdue({ EventDate: new Date(2026, 10, 19, 8, 0, 0) }, now)).toBeFalse();
			expect(isOverdue({ EventDate: new Date(2026, 11, 1) }, now)).toBeFalse();
		});
		it('closed deal, missing or invalid date is not overdue', () => {
			expect(isOverdue({ IsClosed: true, EventDate: new Date(2025, 1, 1) }, now)).toBeFalse();
			expect(isOverdue({}, now)).toBeFalse();
			expect(isOverdue({ EventDate: 'abc' }, now)).toBeFalse();
		});
	});

	describe('indexById / missingIds', () => {
		it('indexes rows by Id', () => {
			const map = indexById([{ Id: 1 }, { Id: 5 }]);
			expect(Object.keys(map)).toEqual(['1', '5']);
			expect(indexById(null)).toEqual({});
		});
		it('returns distinct ids that are not known yet', () => {
			const rows = [{ IDContact: 1 }, { IDContact: 2 }, { IDContact: 2 }, { IDContact: null }, { IDContact: 3 }];
			expect(missingIds(rows, 'IDContact', { 1: {} })).toEqual([2, 3]);
			expect(missingIds(null, 'IDContact', {})).toEqual([]);
		});
	});

	describe('indexById', () => {
		it('indexes numeric keys when Id is a string from storage', () => {
			const map = indexById([{ Id: '30', Name: 'Tiệc cưới' } as any]);
			expect(map[30]?.Name).toBe('Tiệc cưới');
		});
	});

	describe('serviceTypeIcon', () => {
		it('prefers the Icon of the type, then the code map, then a default', () => {
			expect(serviceTypeIcon({ Icon: 'star', Code: 'SVC_WEDDING' })).toBe('star');
			expect(serviceTypeIcon({ Code: 'SVC_WEDDING' })).toBe('heart-outline');
			expect(serviceTypeIcon({ Code: 'OTHER' })).toBe('pricetag-outline');
			expect(serviceTypeIcon(null)).toBe('pricetag-outline');
		});
	});

	describe('sortStages', () => {
		it('sorts every stage by Sort, Lost included', () => {
			const rows = [
				{ Name: 'Báo giá', Outcome: 'Open', Sort: 3 },
				{ Name: 'Hủy deal', Outcome: 'Lost', Sort: 9 },
				{ Name: 'Tiếp nhận', Outcome: 'Open', Sort: 1 },
				{ Name: 'Hợp đồng', Outcome: 'Won', Sort: 4 },
			];
			expect(sortStages(rows).map((r) => r.Name)).toEqual(['Tiếp nhận', 'Báo giá', 'Hợp đồng', 'Hủy deal']);
		});
		it('handles empty input', () => {
			expect(sortStages(null)).toEqual([]);
		});
	});

	describe('buildStageTimelineSteps', () => {
		const stages = [
			{ Id: 1, Name: 'Tiếp nhận', Sort: 1, Color: 'primary' },
			{ Id: 2, Name: 'Báo giá', Sort: 2, Color: 'warning' },
			{ Id: 3, Name: 'Hợp đồng', Sort: 3, Color: 'success' },
			{ Id: 4, Name: 'Hủy deal', Sort: 9, Color: 'danger', Outcome: 'Lost' },
		];

		it('marks only the current stage; node colour comes from the stage', () => {
			const steps = buildStageTimelineSteps(stages, 2);
			expect(steps.map((s) => s.isCurrent)).toEqual([false, true, false, false]);
			expect(steps.map((s) => s.color)).toEqual(['primary', 'warning', 'success', 'danger']);
			expect(steps.map((s) => s.order)).toEqual([1, 2, 3, 4]);
		});

		it('does not mark prior stages done when the deal is on Lost', () => {
			const steps = buildStageTimelineSteps(stages, 4);
			expect(steps.map((s) => s.isCurrent)).toEqual([false, false, false, true]);
			expect(steps[3].color).toBe('danger');
		});

		it('returns empty when there are no stages', () => {
			expect(buildStageTimelineSteps([], 1)).toEqual([]);
			expect(buildStageTimelineSteps(null as any, 1)).toEqual([]);
		});

		it('marks no current when the stage id is unknown', () => {
			expect(buildStageTimelineSteps(stages, 99).every((s) => !s.isCurrent)).toBe(true);
		});
	});

	describe('customerTypeIcon', () => {
		it('uses person for IsPersonal and business otherwise', () => {
			expect(customerTypeIcon(true)).toBe('person-outline');
			expect(customerTypeIcon(false)).toBe('business-outline');
			expect(customerTypeIcon(undefined)).toBe('business-outline');
		});
	});

	describe('applyDealRowViews', () => {
		it('fills customer, owner, type icon, stage and pipeline stages on each row', () => {
			const stageA = { Id: 1, Name: 'Open', Sort: 1 };
			const stageB = { Id: 2, Name: 'Won', Sort: 2 };
			const row: any = { IDContact: 10, IDOwner: 20, IDType: 30, IDStage: 1, IDPipeline: 5 };
			applyDealRowViews([row], {
				contactById: { 10: { Id: 10, Name: 'Lan', IsPersonal: true } },
				ownerById: { 20: { Id: 20, Name: 'Hung' } },
				serviceTypeById: { 30: { Id: 30, Code: 'SVC_WEDDING' } },
				stageById: { 1: stageA },
				stagesByPipeline: { 5: [stageA, stageB] },
			});
			expect(row._Customer).toBe('Lan');
			expect(row._CustomerIsPersonal).toBe(true);
			expect(row._Owner).toBe('Hung');
			expect(row._TypeIcon).toBe('heart-outline');
			expect(row._Stage).toBe(stageA);
			expect(row._Stages).toEqual([stageA, stageB]);
		});

		it('copies IsPersonal false for an organization contact', () => {
			const row: any = { IDContact: 11 };
			applyDealRowViews([row], {
				contactById: { 11: { Id: 11, Name: 'ACME', IsPersonal: false } },
				ownerById: {},
				serviceTypeById: {},
				stageById: {},
				stagesByPipeline: {},
			});
			expect(row._Customer).toBe('ACME');
			expect(row._CustomerIsPersonal).toBe(false);
			expect(customerTypeIcon(row._CustomerIsPersonal)).toBe('business-outline');
		});
	});
});
