import type { Customer, CustomerContact } from "../../../db/types";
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

export function customerLabel(customer: Customer): string {
  return customer.name;
}
