import { Injectable } from '@angular/core';
import { CRM_ContactProvider } from 'src/app/services/static/services.service';

@Injectable({ providedIn: 'root' })
export class CRM_ContactService extends CRM_ContactProvider {
	export(query?: any) {
		return this.commonService.export(this.apiPath, query);
	}

	exportVendors(query?: any) {
		return this.commonService.export(
			{
				getExport: {
					method: 'DOWNLOAD',
					url: () => 'CRM/Contact/VendorExport/',
				},
			},
			query
		);
	}

	importVendors(file: File) {
		return this.commonService.import(
			{
				postImport: {
					method: 'UPLOAD',
					url: () => 'CRM/Contact/VendorImport/',
				},
			},
			file
		);
	}

	findDuplicates(query: { FindBy: string; IgnoredBranch?: boolean }) {
		return this.runAction('GET', 'FindDuplicates', query);
	}

	submitBusinessPartnerForApproval(postDTO: { Ids: number[] }) {
		return this.runAction('POST', 'SubmitBusinessPartnerForApproval/', postDTO);
	}

	approveBusinessPartners(postDTO: { Ids: number[] }) {
		return this.runAction('POST', 'ApproveBusinessPartners/', postDTO);
	}

	disapproveBusinessPartners(postDTO: { Ids: number[] }) {
		return this.runAction('POST', 'DisapproveBusinessPartners/', postDTO);
	}

	searchUnitInforByTaxCode(query?: any) {
		return this.runAction('GET', 'SearchUnitInforByTaxCode', query);
	}

	mergePreview(ids: number[]) {
		return this.runAction('POST', 'MergePreview', { Ids: ids });
	}

	merge(payload: any) {
		return this.runAction('POST', 'Merge', payload);
	}

	posSearch(query?: any) {
		return this.commonService.connect('GET', 'CRM/Contact/POSSearch', query);
	}

	changeIsDefaultTaxAddresses(query: any) {
		return this.commonService.connect('GET', 'CRM/Contact/ChangeIsDefaultTaxAddresses', query).toPromise();
	}

	checkExistWorkPhone(query: any) {
		return this.runAction('GET', 'CheckExistWorkPhone', query);
	}

	loyaltyPoint(query: { IDContact: number }) {
		return this.runAction('GET', 'LoyaltyPoint', query);
	}

	getLoyaltyPoint(query: { IDContact: number }) {
		return this.loyaltyPoint(query);
	}

	/** Typeahead against CRM/Contact list (non-GenCode query shape). */
	searchContacts(query: any) {
		return this.commonService.connect('GET', 'CRM/Contact', query);
	}

	/** Contract screen typeahead: name, code, phone. Observable for ng-select-async. */
	searchForContract(query: { Keyword?: string; Take?: number; Skip?: number }) {
		return this.commonService.connect('GET', 'CRM/Contact/SearchForContract', query);
	}
}
