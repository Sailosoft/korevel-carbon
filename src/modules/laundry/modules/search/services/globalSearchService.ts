import type { Route } from "next";

export type SearchResult = {
  id: string;
  kind: "Order" | "Customer" | "Item" | "Service" | "Garment";
  title: string;
  subtitle: string;
  href: Route;
};

export async function searchEverything(
  query: string,
  load: {
    orders: import("../../../db/types").Order[];
    customers: import("../../../db/types").Customer[];
    contacts: import("../../../db/types").CustomerContact[];
    items: import("../../../db/types").Item[];
    services: import("../../../db/types").Service[];
    garments: import("../../../db/types").Garment[];
  },
): Promise<SearchResult[]> {
  const needle = query.trim().toLowerCase();
  if (needle === "") return [];
  const results: SearchResult[] = [];
  const customersById = new Map(load.customers.map((customer) => [customer.id, customer]));

  for (const order of load.orders) {
    if (order.deletedAt !== null) continue;
    const customerName = customersById.get(order.customerId)?.name ?? "";
    if (
      order.orderNumber.toLowerCase().includes(needle) ||
      customerName.toLowerCase().includes(needle) ||
      (order.trackingToken ?? "").toLowerCase().includes(needle)
    ) {
      results.push({
        id: order.id,
        kind: "Order",
        title: order.orderNumber,
        subtitle: `${customerName || "Unknown customer"} · ${order.status}`,
        href: `/modules/laundry/orders/${order.id}` as Route,
      });
    }
  }

  const contactsByCustomer = new Map<string, string[]>();
  for (const contact of load.contacts) {
    const list = contactsByCustomer.get(contact.customerId) ?? [];
    list.push(contact.contactNumber);
    contactsByCustomer.set(contact.customerId, list);
  }
  for (const customer of load.customers) {
    if (customer.deletedAt !== null) continue;
    const phones = (contactsByCustomer.get(customer.id) ?? []).join(" ");
    if (
      customer.name.toLowerCase().includes(needle) ||
      (customer.email ?? "").toLowerCase().includes(needle) ||
      phones.toLowerCase().includes(needle)
    ) {
      results.push({
        id: customer.id,
        kind: "Customer",
        title: customer.name,
        subtitle: customer.email || phones || "Customer profile",
        href: `/modules/laundry/customers/${customer.id}` as Route,
      });
    }
  }

  for (const item of load.items) {
    if (item.deletedAt !== null) continue;
    if (
      item.name.toLowerCase().includes(needle) ||
      (item.sku ?? "").toLowerCase().includes(needle) ||
      item.description.toLowerCase().includes(needle)
    ) {
      results.push({
        id: item.id,
        kind: "Item",
        title: item.name,
        subtitle: `${item.sku ?? "No SKU"} · stock ${item.stockQuantity} ${item.unit}`,
        href: `/modules/laundry/catalog?tab=items&q=${encodeURIComponent(item.name)}` as Route,
      });
    }
  }

  for (const service of load.services) {
    if (service.deletedAt !== null) continue;
    if (
      service.name.toLowerCase().includes(needle) ||
      (service.sku ?? "").toLowerCase().includes(needle)
    ) {
      results.push({
        id: service.id,
        kind: "Service",
        title: service.name,
        subtitle: service.sku ?? "Service",
        href: `/modules/laundry/catalog?tab=services&q=${encodeURIComponent(service.name)}` as Route,
      });
    }
  }

  for (const garment of load.garments) {
    if (garment.deletedAt !== null) continue;
    if (garment.tagCode.toLowerCase().includes(needle)) {
      const order = load.orders.find((candidate) => candidate.id === garment.orderId);
      results.push({
        id: garment.id,
        kind: "Garment",
        title: garment.tagCode,
        subtitle: `${garment.description} · ${order?.orderNumber ?? "Order"}`,
        href: `/modules/laundry/orders/${garment.orderId}` as Route,
      });
    }
  }

  const order: Record<SearchResult["kind"], number> = {
    Order: 0,
    Garment: 1,
    Customer: 2,
    Item: 3,
    Service: 4,
  };
  return results
    .sort((a, b) => order[a.kind] - order[b.kind] || a.title.localeCompare(b.title))
    .slice(0, 30);
}
