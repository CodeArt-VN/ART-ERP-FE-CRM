import {
	BANQUET_PHASE_ACCEPTED,
	BANQUET_PHASE_FINALIZED,
	canCreateContractFromQuotations,
	canCreateSaleOrderFromContracts,
	canCreateQuoteNewVersion,
	canMarkQuoteSent,
	canShowAcceptBanquet,
	canShowCloseBanquet,
	canShowCreateARFromBanquet,
	canShowFinalizeBanquet,
	clauseDepthMap,
	hallBookingNeedsAttention,
	paymentDueClauses,
	pickDefaultContractForSaleOrder,
	pickSignedContract,
} from './opportunity-flow.util';

describe('opportunity-flow.util', () => {
	it('canCreateContractFromQuotations: allowed without quote approval', () => {
		expect(canCreateContractFromQuotations([])).toBe(true);
		expect(canCreateContractFromQuotations([{ Status: 'Draft' }])).toBe(true);
		expect(canCreateContractFromQuotations([{ Status: 'Approved' }])).toBe(true);
	});

	it('pickSignedContract: first Signed row', () => {
		expect(pickSignedContract(null)).toBeNull();
		expect(pickSignedContract([{ Id: 1, Status: 'Approved' }])).toBeNull();
		expect(pickSignedContract([{ Id: 2, Status: 'Signed' }, { Id: 3, Status: 'Signed' }])).toEqual(jasmine.objectContaining({ Id: 2 }));
	});

	it('canCreateSaleOrderFromContracts: allowed without Signed contract', () => {
		expect(canCreateSaleOrderFromContracts([])).toBe(true);
		expect(canCreateSaleOrderFromContracts([{ Id: 1, Status: 'Approved' }])).toBe(true);
		expect(canCreateSaleOrderFromContracts([{ Id: 1, Status: 'Draft' }])).toBe(true);
	});

	it('pickDefaultContractForSaleOrder: prefer Signed else first', () => {
		expect(pickDefaultContractForSaleOrder(null)).toBeNull();
		expect(pickDefaultContractForSaleOrder([{ Id: 1, Status: 'Approved' }])).toEqual(jasmine.objectContaining({ Id: 1 }));
		expect(
			pickDefaultContractForSaleOrder([
				{ Id: 1, Status: 'Approved' },
				{ Id: 2, Status: 'Signed' },
			])
		).toEqual(jasmine.objectContaining({ Id: 2 }));
	});

	it('quote version lifecycle helpers', () => {
		expect(canMarkQuoteSent({ Status: 'Approved' })).toBe(true);
		expect(canMarkQuoteSent({ Status: 'Draft' })).toBe(false);
		expect(canCreateQuoteNewVersion({ Status: 'Sent' })).toBe(true);
		expect(canCreateQuoteNewVersion({ Status: 'Draft' })).toBe(false);
	});

	it('hallBookingNeedsAttention: Unapproved or cascade cancel reason', () => {
		expect(hallBookingNeedsAttention([{ Status: 'Confirmed' }])).toBe(false);
		expect(hallBookingNeedsAttention([{ Status: 'Unapproved' }])).toBe(true);
		expect(hallBookingNeedsAttention([{ Status: 'Canceled', CancelReason: 'Hủy vì booking của cơ hội OPP-1' }])).toBe(true);
	});

	it('paymentDueClauses: payment terms Due or PartiallyPaid only', () => {
		const rows = [
			{ IsPaymentTerm: true, PaymentStatus: 'Due' },
			{ IsPaymentTerm: true, PaymentStatus: 'Planned' },
			{ IsPaymentTerm: false, PaymentStatus: 'Due' },
			{ IsPaymentTerm: true, PaymentStatus: 'PartiallyPaid' },
		];
		expect(paymentDueClauses(rows).length).toBe(2);
	});

	it('banquet SO actions follow BanquetCloseRules', () => {
		const opp = { IDOpportunity: 10, Status: 'Approved' };
		expect(canShowFinalizeBanquet(opp)).toBe(true);
		expect(canShowFinalizeBanquet({ IDOpportunity: 10, Status: 'Done' })).toBe(false);
		expect(canShowFinalizeBanquet({ IDOpportunity: 0, Status: 'Approved' })).toBe(false);

		expect(canShowAcceptBanquet({ ...opp, BanquetPhase: BANQUET_PHASE_FINALIZED })).toBe(true);
		expect(canShowAcceptBanquet({ ...opp, BanquetPhase: undefined })).toBe(false);

		expect(canShowCloseBanquet({ ...opp, BanquetPhase: BANQUET_PHASE_ACCEPTED })).toBe(true);
		expect(canShowCloseBanquet({ ...opp, BanquetPhase: BANQUET_PHASE_FINALIZED })).toBe(false);

		expect(canShowCreateARFromBanquet({ IDOpportunity: 10, Status: 'Done' })).toBe(true);
		expect(canShowCreateARFromBanquet({ IDOpportunity: 10, Status: 'Approved' })).toBe(false);
	});

	it('clauseDepthMap nests by IDParent', () => {
		const d = clauseDepthMap([
			{ Id: 1, IDParent: null },
			{ Id: 2, IDParent: 1 },
			{ Id: 3, IDParent: 2 },
		]);
		expect(d.get(1)).toBe(0);
		expect(d.get(2)).toBe(1);
		expect(d.get(3)).toBe(2);
	});
});