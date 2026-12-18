import type { Customer, CustomerAddress, CustomerContact } from "../../../db/types";
import type { CustomerFilters } from "../types";

export function sortCustomersByName(customers: Customer[]): Customer[] {
  return [...customers].sort((a, b) => a.name.localeCompare(b.name));
}

export function filterCustomers(
  customers: Customer[],
  filters: CustomerFilters,
  contactsByCustomer: Map<string, CustomerContact[]>,
): Customer[] {
  const needle = filters.search.trim().toLowerCase();
  if (needle === "") return customers;

  return customers.filter((customer) => {
    if (customer.name.toLowerCase().includes(needle)) return true;
    if ((customer.email ?? "").toLowerCase().includes(needle)) return true;
    if ((customer.notes ?? "").toLowerCase().includes(needle)) return true;
    const contacts = contactsByCustomer.get(customer.id) ?? [];
    return contacts.some((contact) => contact.contactNumber.toLowerCase().includes(needle));
  });
}

export type CustomerSummary = {
  customerId: string;
  lifetimeValue: number;
  outstanding: number;
  orderCount: number;
  lastOrderAt: string | null;
};

export function computeCustomerSummaries(
  customers: Customer[],
  orders: import("../../../db/types").Order[],
  payments: import("../../../db/types").Payment[],
  refunds: import("../../../db/types").Refund[],
): Map<string, CustomerSummary> {
  const result = new Map<string, CustomerSummary>();
  for (const customer of customers) {
    result.set(customer.id, {
      customerId: customer.id,
      lifetimeValue: 0,
      outstanding: 0,
      orderCount: 0,
      lastOrderAt: null,
    });
  }
  for (const order of orders) {
    if (order.deletedAt !== null) continue;
    const summary = result.get(order.customerId);
    if (!summary) continue;
    if (order.status !== "Draft" && order.status !== "Cancelled") {
      summary.orderCount += 1;
      if (!summary.lastOrderAt || order.createdAt > summary.lastOrderAt) {
        summary.lastOrderAt = order.createdAt;
      }
      const orderRefunds = refunds
        .filter((refund) => refund.orderId === order.id && refund.status === "Completed")
        .reduce((sum, refund) => sum + refund.amount, 0);
      summary.lifetimeValue += Math.max(0, order.total - orderRefunds);
      if (order.status === "Pending" || order.status === "Confirmed" || order.status === "Fulfilled") {
        const orderPayments = payments.filter((payment) => payment.orderId === order.id);
        const paid = orderPayments
          .filter(
            (payment) =>
              payment.paidAt !== null &&
              (payment.status === "Paid" ||
                payment.status === "PartiallyRefunded" ||
                payment.status === "Refunded"),
          )
          .reduce((sum, payment) => sum + payment.amount, 0);
        const refunded = refunds
          .filter((refund) => refund.orderId === order.id && refund.status === "Completed")
          .reduce((sum, refund) => sum + refund.amount, 0);
        summary.outstanding += Math.max(0, order.total - (paid - refunded));
      }
    }
  }
  return result;
}

export function groupContactsByCustomer(
  contacts: CustomerContact[],
): Map<string, CustomerContact[]> {
  const grouped = new Map<string, CustomerContact[]>();
  for (const contact of contacts) {
    const list = grouped.get(contact.customerId);
    if (list) {
      list.push(contact);
    } else {
      grouped.set(contact.customerId, [contact]);
    }
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => {
      if (a.isMain !== b.isMain) return a.isMain ? -1 : 1;
      return a.createdAt.localeCompare(b.createdAt);
    });
  }
  return grouped;
}

export function mainContactOf(contacts: CustomerContact[] | undefined): CustomerContact | null {
  if (!contacts || contacts.length === 0) return null;
  return contacts.find((contact) => contact.isMain) ?? contacts[0];
}

export function groupAddressesByCustomer(
  addresses: CustomerAddress[],
): Map<string, CustomerAddress[]> {
  const grouped = new Map<string, CustomerAddress[]>();
  for (const address of addresses) {
    const list = grouped.get(address.customerId);
    if (list) {
      list.push(address);
    } else {
      grouped.set(address.customerId, [address]);
    }
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return a.createdAt.localeCompare(b.createdAt);
    });
  }
  return grouped;
}

export function primaryAddressOf(
  addresses: CustomerAddress[] | undefined,
): CustomerAddress | null {
  if (!addresses || addresses.length === 0) return null;
  return addresses.find((address) => address.isPrimary) ?? addresses[0];
}

export function addressLabel(address: CustomerAddress): string {
  return [address.line1, address.city].filter((part) => part !== "").join(", ");
}

export function customerLabel(customer: Customer): string {
  return customer.name;
}
