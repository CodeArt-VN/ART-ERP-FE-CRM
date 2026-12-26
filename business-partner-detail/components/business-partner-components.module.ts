import { NgModule } from '@angular/core';
import { IonicStandaloneModule } from '@app/ionic-standalone';
import { CommonModule } from '@angular/common';
import { ShareModule } from 'src/app/share.module';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { BpPersonInfoComponent } from './bp-person-info/bp-person-info.component';
import { BpReferenceCodeComponent } from './bp-reference-code/bp-reference-code.component';
import { BpContactPointComponent } from './bp-contact-point/bp-contact-point.component';
import { BpStorerInfoComponent } from './bp-storer-info/bp-storer-info.component';
import { GoogleMapsModule } from '@angular/google-maps';
import { BpAddressComponent } from './bp-address/bp-address.component';
import { BpMapComponent } from './bp-map/bp-map.component';
import { BpOutletInfoComponent } from './bp-outlet-info/bp-outlet-info.component';
import { BPItemsComponent } from './bp-items/bp-items.component';
import { RouterModule } from '@angular/router';
import { MapCompsModule } from 'src/app/components/map-comps/map-comps.module';
import { BpTaxAddressComponent } from './bp-tax-address/bp-tax-address.component';
import { BpTaxAddressModal } from '../bp-tax-address-modal/bp-tax-address-modal.component';
import { ItemPickerPage } from 'src/app/pages/WMS/item-picker/item-picker.page';
import { TaxInfoComponent } from './tax-info/tax-info.component';
import { BpMasterCoveragePlanComponent } from './bp-master-coverage-plan/bp-master-coverage-plan.component';
import { BpRecentOrderComponent } from './bp-recent-order/bp-recent-order.component';
import { BpMembershipLoyaltyHistoryComponent } from './bp-membership-loyalty-history/bp-membership-loyalty-history.component';

@NgModule({
	imports: [IonicStandaloneModule, CommonModule, ShareModule, RouterModule, FormsModule, MapCompsModule, ReactiveFormsModule, GoogleMapsModule],
	declarations: [
		BpPersonInfoComponent,
		BpReferenceCodeComponent,
		BpContactPointComponent,
		BpStorerInfoComponent,
		BpAddressComponent,
		BpTaxAddressComponent,
		BpTaxAddressModal,
		TaxInfoComponent,
		BpMapComponent,
		BpOutletInfoComponent,
		BPItemsComponent,
		ItemPickerPage,
		BpMasterCoveragePlanComponent,
		BpRecentOrderComponent,
		BpMembershipLoyaltyHistoryComponent,
	],
	exports: [
		BpPersonInfoComponent,
		BpReferenceCodeComponent,
		BpContactPointComponent,
		BpStorerInfoComponent,
		BpAddressComponent,
		BpTaxAddressComponent,
		BpTaxAddressModal,
		TaxInfoComponent,
		BpMapComponent,
		BpOutletInfoComponent,
		BPItemsComponent,
		ItemPickerPage,
		BpMasterCoveragePlanComponent,
		BpRecentOrderComponent,
		BpMembershipLoyaltyHistoryComponent,
	],
})
export class BusinessPartnerComponentsModule {}
