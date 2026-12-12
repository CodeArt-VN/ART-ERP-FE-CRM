import { ChangeDetectorRef, Component, Input, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { LoadingController, ModalController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { EnvService } from 'src/app/services/core/env.service';
import { ContractClauseService } from 'src/app/services/crm/contract-clause.service';
import { buildAllocateLines, hasAllocateLines, paymentTermsForAllocate, resolveDefaultContractId, resolveIncomingPaymentId } from './allocate-payment-clauses.util';

@Component({
	selector: 'app-allocate-payment-modal',
	templateUrl: './allocate-payment-modal.page.html',
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	providers: [ContractClauseService],
})
export class AllocatePaymentModalPage extends PageBase implements OnInit {
	@Input() payment: any;
	@Input() contracts: any[] = [];
	@Input() idCustomer?: number;
	@Input() idBranch?: number;

	busy = false;
	clauseLoading = false;
	selectedContractId: number = null;
	clauseTerms: any[] = [];
	amountByClauseId: Record<number, number> = {};

	public contractClauseService = inject(ContractClauseService);

	constructor(
		public env: EnvService,
		public modalController: ModalController,
		public loadingController: LoadingController,
		public cdr: ChangeDetectorRef
	) {
		super();
	}

	get signedContracts(): any[] {
		return (this.contracts || []).filter((c) => c?.Status === 'Signed' && Number(c?.Id) > 0);
	}

	get incomingPaymentId(): number {
		return resolveIncomingPaymentId(this.payment);
	}

	get paymentLabel(): string {
		const p = this.payment || {};
		return p.Code || p.Name || '#' + (p.IDIncomingPayment || p.Id);
	}

	get paymentAmount(): number {
		return Number(this.payment?.Amount) || 0;
	}

	ngOnInit() {
		this.selectedContractId = resolveDefaultContractId(this.payment, this.contracts);
		if (this.selectedContractId) {
			this.loadClauses();
		}
	}

	async onContractChange(id: number) {
		this.selectedContractId = Number(id) || null;
		await this.loadClauses();
	}

	async loadClauses() {
		const idContract = Number(this.selectedContractId);
		if (!idContract) {
			this.clauseTerms = [];
			this.amountByClauseId = {};
			return;
		}
		this.clauseLoading = true;
		try {
			const rows = await this.contractClauseService.listByContract(idContract);
			this.clauseTerms = paymentTermsForAllocate(rows);
			this.amountByClauseId = {};
		} catch (err: any) {
			this.clauseTerms = [];
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		this.clauseLoading = false;
		this.cdr.detectChanges();
	}

	async closeModal() {
		await this.modalController.dismiss(null, 'cancel');
	}

	async submitAllocate() {
		if (this.busy || !this.incomingPaymentId || !this.selectedContractId) return;
		const lines = buildAllocateLines(this.clauseTerms, this.amountByClauseId);
		if (!hasAllocateLines(lines)) {
			this.env.showMessage('Enter an amount for at least one payment term.', 'warning');
			return;
		}
		this.busy = true;
		const loader = await this.loadingController.create({ message: 'Please wait for a few moments' });
		await loader.present();
		try {
			await this.contractClauseService.allocatePayment({
				IDIncomingPayment: this.incomingPaymentId,
				IDContract: this.selectedContractId,
				IDCustomer: this.idCustomer || this.payment?.IDCustomer || undefined,
				IDBranch: this.idBranch || this.payment?.IDBranch || this.env.selectedBranch,
				Lines: lines,
			});
			this.env.showMessage('Saving completed!', 'success');
			await this.modalController.dismiss({ refresh: true }, 'saved');
		} catch (err: any) {
			this.env.showMessage(err?.error?.Message || err?.message || String(err), 'danger');
		}
		await loader.dismiss().catch(() => undefined);
		this.busy = false;
	}
}
