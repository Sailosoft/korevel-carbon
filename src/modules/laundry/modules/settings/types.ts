import type { AppSettings } from "../../db/types";

export const SETTINGS_ID = "default";

export function defaultSettings(now = new Date().toISOString()): AppSettings {
  return {
    id: SETTINGS_ID,
    storeName: "Laundry Ops",
    addressLine1: "",
    addressLine2: "",
    city: "",
    region: "",
    postalCode: "",
    phone: "",
    email: "",
    taxLabel: "VAT",
    taxId: "",
    defaultTaxRate: 0,
    orderNumber: {
      prefix: "LND",
      includeDate: true,
      dateFormat: "YYYYMMDD",
      padding: 4,
      reset: "Daily",
    },
    receiptFooter: "Thank you for your business!",
    slipFooter: "Present this slip when claiming your laundry.",
    invoiceFooter: "Thank you for trusting us with your garments.",
    loyalty: {
      enabled: true,
      earnMinorPerPoint: 1000,
      pointValueMinor: 100,
      minRedeemPoints: 50,
    },
    updatedAt: now,
  };
}
