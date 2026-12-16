/**
 * Dịch vụ lập phiếu thu và tra cứu công nợ (UC08, UC09, FR09, FR10, BR11–BR13).
 * Lập phiếu thu qua RPC `create_payment`; tra cứu công nợ qua view `enrollment_balances`.
 */
export const PAYMENTS_SERVICE_STATUS = 'scaffold' as const;
