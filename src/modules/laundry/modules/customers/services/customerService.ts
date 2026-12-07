import { laundryDb } from "../../../db/database";
import type { Customer, CustomerContact } from "../../../db/types";
import { newId, ID_PREFIX } from "../../../lib/ids";
import { requiredText } from "../../../lib/validation";
import type { CustomerInput } from "../types";

type NormalizedContact = {
  id: string;
  contactNumber: string;
  isMain: boolean;
};

function normalizeContacts(input: CustomerInput): NormalizedContact[] {
  const contacts = input.contacts
    .map((contact) => ({
      id: contact.id ?? newId(ID_PREFIX.contact),
      contactNumber: contact.contactNumber.trim(),
      isMain: contact.isMain,
    }))
    .filter((contact) => contact.contactNumber !== "");

  if (contacts.length === 0) return [];

  const mainIndex = Math.max(
    0,
    contacts.findIndex((contact) => contact.isMain),
  );

  return contacts.map((contact, index) => ({ ...contact, isMain: index === mainIndex }));
}

export async function saveCustomer(input: CustomerInput): Promise<Customer> {
  const name = requiredText(input.name, "Customer name");
  const contacts = normalizeContacts(input);

  return laundryDb.transaction(
    "rw",
    laundryDb.customers,
    laundryDb.customerContacts,
    async () => {
      const now = new Date().toISOString();

      if (input.id) {
        const existing = await laundryDb.customers.get(input.id);
        if (!existing || existing.deletedAt !== null) {
          throw new Error("This customer no longer exists.");
        }

        const existingContacts = await laundryDb.customerContacts
          .where("customerId")
          .equals(input.id)
          .toArray();
        const existingById = new Map<string, CustomerContact>(
          existingContacts.map((contact) => [contact.id, contact]),
        );
        const keptIds = new Set(contacts.map((contact) => contact.id));

        const removed = existingContacts.filter((contact) => !keptIds.has(contact.id));
        if (removed.length > 0) {
          await laundryDb.customerContacts.bulkDelete(removed.map((contact) => contact.id));
        }

        const updatedContacts: CustomerContact[] = contacts.map((contact) => {
          const before = existingById.get(contact.id);
          return {
            id: contact.id,
            customerId: input.id as string,
            contactNumber: contact.contactNumber,
            isMain: contact.isMain,
            createdAt: before?.createdAt ?? now,
            updatedAt: now,
          };
        });
        if (updatedContacts.length > 0) {
          await laundryDb.customerContacts.bulkPut(updatedContacts);
        }

        const updated: Customer = { ...existing, name, updatedAt: now };
        await laundryDb.customers.put(updated);
        return updated;
      }

      const created: Customer = {
        id: newId(ID_PREFIX.customer),
        name,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await laundryDb.customers.add(created);

      if (contacts.length > 0) {
        await laundryDb.customerContacts.bulkPut(
          contacts.map((contact) => ({
            id: contact.id,
            customerId: created.id,
            contactNumber: contact.contactNumber,
            isMain: contact.isMain,
            createdAt: now,
            updatedAt: now,
          })),
        );
      }

      return created;
    },
  );
}

export async function deleteCustomer(id: string): Promise<void> {
  await laundryDb.transaction("rw", laundryDb.customers, async () => {
    const customer = await laundryDb.customers.get(id);
    if (!customer || customer.deletedAt !== null) {
      throw new Error("This customer no longer exists.");
    }
    const now = new Date().toISOString();
    await laundryDb.customers.put({ ...customer, deletedAt: now, updatedAt: now });
  });
}
