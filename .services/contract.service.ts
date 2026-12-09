import { Injectable } from '@angular/core';
import { CRM_ContractProvider } from 'src/app/services/static/services.service';

@Injectable({ providedIn: 'root' })
export class CRM_ContractService extends CRM_ContractProvider {
	runContractAction(action: string, body: any) {
		return this.runAction('POST', action, body);
	}

	sign(body: { IDContract: number; ForceSign?: boolean }) {
		return this.runAction('POST', 'Sign', body);
	}

	print(contractId: number) {
		return this.runAction('GET', 'Print/' + contractId);
	}

	amendment(body: { IDContract: number }) {
		return this.runAction('POST', 'Amendment', body);
	}

	liquidate(body: { IDContract: number }) {
		return this.runAction('POST', 'Liquidate', body);
	}
}
