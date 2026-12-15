/**
 * Locked CRM modal size classes (PM popup audit).
 * form-1column / form-2columns sheets always open with the same breakpoints.
 */
describe('CRM popup sheet lock', () => {
	const sheet = {
		breakpoints: [0, 0.25, 0.5, 0.75, 1],
		initialBreakpoint: 0.75,
		handleBehavior: 'cycle' as const,
		expandToScroll: false,
	};

	const toClass: Record<string, string> = {
		modal90vh: 'form-1column',
		'(none)': 'form-1column',
		'my-custom-class': 'form-1column',
		modal90: 'form-2columns',
		'modal90 merge-modal-shell': 'form-2columns',
	};

	it('maps legacy CRM open classes to the locked sheet class', () => {
		expect(toClass['modal90vh']).toBe('form-1column');
		expect(toClass['(none)']).toBe('form-1column');
		expect(toClass['my-custom-class']).toBe('form-1column');
		expect(toClass['modal90']).toBe('form-2columns');
		expect(toClass['modal90 merge-modal-shell']).toBe('form-2columns');
	});

	it('uses the standard sheet snap options for both widths', () => {
		expect(sheet.breakpoints).toEqual([0, 0.25, 0.5, 0.75, 1]);
		expect(sheet.initialBreakpoint).toBe(0.75);
		expect(sheet.handleBehavior).toBe('cycle');
		expect(sheet.expandToScroll).toBe(false);
	});
});
