import {
	CRM_CONTRACT_TEMPLATE_TOKENS,
	buildTaskPaymentOverview,
	clausePlainText,
	crmContractA4PreviewCss,
	defaultTemplateSegment,
	filterClauses,
	htmlFromWordprocessingXml,
	previewTemplateHtml,
	publicTemplateRemark,
	unfilledTemplatePlaceholders,
} from './crm-contract-template-detail.util';

describe('crm-contract-template-detail.util', () => {
	it('tokens have unique Code and Quill Group/SubGroup', () => {
		const codes = CRM_CONTRACT_TEMPLATE_TOKENS.map((t) => t.Code);
		expect(new Set(codes).size).toBe(codes.length);
		CRM_CONTRACT_TEMPLATE_TOKENS.forEach((t) => {
			expect(t.Code.trim()).toBeTruthy();
			expect(t.Name.trim()).toBeTruthy();
			expect(t.Group.trim()).toBeTruthy();
			expect(t.SubGroup.trim()).toBeTruthy();
		});
	});

	it('covers Party Banquet Payment groups for CLM sidebar', () => {
		const groups = new Set(CRM_CONTRACT_TEMPLATE_TOKENS.map((t) => t.Group));
		expect(groups.has('Party')).toBe(true);
		expect(groups.has('Banquet')).toBe(true);
		expect(groups.has('Payment')).toBe(true);
	});

	it('publicTemplateRemark hides Wave C seed', () => {
		expect(publicTemplateRemark('Wave C seed', 'CRM contract templates')).toBe('CRM contract templates');
		expect(publicTemplateRemark('Standard wedding', null)).toBe('Standard wedding');
		expect(publicTemplateRemark('', 'Fallback')).toBe('Fallback');
	});

	it('filterClauses matches name and clause no', () => {
		const rows = [
			{ Id: 1, Name: 'Deposit', ClauseNo: '1.1' },
			{ Id: 2, Name: 'Cancellation', ClauseNo: '2' },
		];
		expect(filterClauses(rows, 'dep').map((r) => r.Id)).toEqual([1]);
		expect(filterClauses(rows, '2').map((r) => r.Id)).toEqual([2]);
		expect(filterClauses(rows, '').length).toBe(2);
		expect(filterClauses(null, 'x')).toEqual([]);
	});

	it('defaultTemplateSegment is author-first when Id exists', () => {
		expect(defaultTemplateSegment(true)).toBe('s1');
		expect(defaultTemplateSegment(false)).toBe('s3');
	});

	it('unfilledTemplatePlaceholders keeps GuestName on a template body', () => {
		expect(unfilledTemplatePlaceholders('<p>Khách [GuestName], ngày [EventDate].</p>')).toEqual(['[GuestName]', '[EventDate]']);
		expect(unfilledTemplatePlaceholders('<p>Khách Nguyễn Văn A.</p>')).toEqual([]);
	});

	it('clausePlainText strips html for the library list', () => {
		expect(clausePlainText('<p>Bên thuê đặt cọc 30%.</p>')).toBe('Bên thuê đặt cọc 30%.');
		expect(clausePlainText('')).toBe('');
	});

	it('includes SignDate for the insert picker', () => {
		expect(CRM_CONTRACT_TEMPLATE_TOKENS.some((t) => t.Code === 'SignDate')).toBe(true);
	});

	it('previewTemplateHtml shows field names instead of codes', () => {
		const html = previewTemplateHtml('<p>Khách [GuestName], ký [SignDate].</p>', (code) => (code === 'GuestName' ? 'Tên khách' : code === 'SignDate' ? 'Ngày ký' : code));
		expect(html).toBe('<p>Khách «Tên khách», ký «Ngày ký».</p>');
	});

	it('previewTemplateHtml keeps Quill alignment classes', () => {
		const html = previewTemplateHtml('<p class="ql-align-center">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>', (code) => code);
		expect(html).toContain('ql-align-center');
	});

	it('crmContractA4PreviewCss sets A4 page size and sheet chrome', () => {
		const css = crmContractA4PreviewCss();
		expect(css).toContain('size: A4');
		expect(css).toContain('margin: 18mm 16mm');
		expect(css).toContain('.pagedjs_page');
		expect(css).toContain('ql-align-center');
		expect(css).toContain('data-list=ordered');
		expect(css).toContain('.pagedjs_area');
	});

	it('buildTaskPaymentOverview keeps every clause as a parent-child tree', () => {
		const overview = buildTaskPaymentOverview([
			{ Id: 1, Name: 'Work pack', Sort: 1 },
			{ Id: 2, IDParent: 1, Name: 'Setup', IsTask: true, OffsetDays: 2, Sort: 2 },
			{ Id: 3, Name: 'Deposit', IsPaymentTerm: true, Percent: 30, TriggerType: 'OnSign', OffsetDays: 0, Sort: 3 },
			{ Id: 4, Name: 'Boilerplate', Sort: 4 },
		]);
		expect(overview.rows.map((r) => r.Id)).toEqual([1, 2, 3, 4]);
		expect(overview.rows.map((r) => r.depth)).toEqual([0, 1, 0, 0]);
	});

	it('htmlFromWordprocessingXml keeps paragraph text and bracket placeholders', () => {
		const xml = '<w:document><w:p><w:r><w:t>Khách [GuestName]</w:t></w:r></w:p><w:p><w:r><w:t>Ngày ký [SignDate]</w:t></w:r></w:p></w:document>';
		const html = htmlFromWordprocessingXml(xml);
		expect(html).toContain('[GuestName]');
		expect(html).toContain('[SignDate]');
		expect(unfilledTemplatePlaceholders(html)).toEqual(['[GuestName]', '[SignDate]']);
	});
});
