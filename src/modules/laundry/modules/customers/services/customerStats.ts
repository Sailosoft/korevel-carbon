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
    const contacts = contactsByCustomer.get(customer.id) ?? [];
    return contacts.some((contact) => contact.contactNumber.toLowerCase().includes(needle));
  });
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
