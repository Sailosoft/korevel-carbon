import type { Payment, PaymentMethod, PaymentStatus, Refund } from "../../db/types";

export type PaymentInput = {
  orderId: string;
  method: PaymentMethod;
  amountMinor: number;
  transactionReference: string;
  status?: "Paid" | "Authorized" | "Pending";
  isDeposit?: boolean;
  tenderedAmountMinor?: number;
  pointsToRedeem?: number;
};

export type RefundInput = {
  paymentId: string;
  amountMinor: number;
  reason: string;
};

export type LedgerRow = {
  payment: Payment;
  refunded: number;
  refunds: Refund[];
  orderNumber: string;
  customerName: string;
};

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  "Cash",
  "Card",
  "BankTransfer",
  "EWallet",
  "StoreCredit",
  "Loyalty",
];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  Cash: "Cash",
  Card: "Card",
  BankTransfer: "Bank transfer",
  EWallet: "E-wallet",
  StoreCredit: "Store credit",
  Loyalty: "Loyalty points",
};

export const PAYMENT_METHOD_OPTIONS = PAYMENT_METHODS.map((method) => ({
  value: method,
  label: PAYMENT_METHOD_LABEL[method],
}));

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  Pending: "Pending",
  Authorized: "Authorized",
  Paid: "Paid",
  Failed: "Failed",
  PartiallyRefunded: "Partially refunded",
  Refunded: "Refunded",
  Voided: "Voided",
};
