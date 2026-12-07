import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { Customer, CustomerContact } from "../../../db/types";
import { sortCustomersByName } from "../services/customerStats";
import type { CustomerOption } from "../types";

export function useCustomers(): Customer[] | undefined {
  return useLiveQuery(async () => {
    const customers = await laundryDb.customers.toArray();
    return sortCustomersByName(customers.filter((customer) => customer.deletedAt === null));
  }, []);
}

export function useCustomer(id: string | null): Customer | undefined {
  return useLiveQuery(async () => {
    if (!id) return undefined;
    const customer = await laundryDb.customers.get(id);
    return customer && customer.deletedAt === null ? customer : undefined;
  }, [id]);
}

export function useCustomerContacts(customerId: string | null): CustomerContact[] | undefined {
  return useLiveQuery(async () => {
    if (!customerId) return [];
    return laundryDb.customerContacts.where("customerId").equals(customerId).toArray();
  }, [customerId]);
}

export function useAllCustomerContacts(): CustomerContact[] | undefined {
  return useLiveQuery(async () => laundryDb.customerContacts.toArray(), []);
}

export function useCustomerOptions(): CustomerOption[] | undefined {
  return useLiveQuery(async () => {
    const customers = sortCustomersByName(
      (await laundryDb.customers.toArray()).filter((customer) => customer.deletedAt === null),
    );
    return customers.map((customer) => ({ value: customer.id, label: customer.name }));
  }, []);
}
