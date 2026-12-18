import { laundryDb } from "../../../db/database";
import { assertPermission } from "../../auth/services/actor";
import type { Customer, CustomerAddress, CustomerContact } from "../../../db/types";
import { newId, ID_PREFIX } from "../../../lib/ids";
import { requiredText } from "../../../lib/validation";
import type { CustomerInput } from "../types";

type NormalizedContact = {
  id: string;
  contactNumber: string;
  isMain: boolean;
};

type NormalizedAddress = {
  id: string;
  label: string;
  line1: string;
  line2: string | null;
  city: string;
  region: string | null;
  postalCode: string | null;
  notes: string | null;
  isPrimary: boolean;
};

function normalizeText(value: string): string {
  return value.trim();
}

function nullIfEmpty(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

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

function normalizeAddresses(input: CustomerInput): NormalizedAddress[] {
  const addresses = input.addresses
    .map((address) => ({
      id: address.id ?? newId(ID_PREFIX.address),
      label: normalizeText(address.label) || "Address",
      line1: normalizeText(address.line1),
      line2: nullIfEmpty(address.line2),
      city: normalizeText(address.city),
      region: nullIfEmpty(address.region),
      postalCode: nullIfEmpty(address.postalCode),
      notes: nullIfEmpty(address.notes),
      isPrimary: address.isPrimary,
    }))
    .filter((address) => address.line1 !== "" || address.city !== "");

  if (addresses.length === 0) return [];

  const primaryIndex = Math.max(
    0,
    addresses.findIndex((address) => address.isPrimary),
  );

  return addresses.map((address, index) => ({ ...address, isPrimary: index === primaryIndex }));
}

export async function saveCustomer(input: CustomerInput): Promise<Customer> {
  await assertPermission("customers.manage");
  const name = requiredText(input.name, "Customer name");
  const email = (input.email ?? "").trim();
  if (email !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a valid email address.");
  }
  const notes = (input.notes ?? "").trim();
  const contacts = normalizeContacts(input);
  const addresses = normalizeAddresses(input);

  return laundryDb.transaction(
    "rw",
    laundryDb.customers,
    laundryDb.customerContacts,
    laundryDb.customerAddresses,
    async () => {
      const now = new Date().toISOString();

      if (input.id) {
        const existing = await laundryDb.customers.get(input.id);
        if (!existing || existing.deletedAt !== null) {
          throw new Error("This customer no longer exists.");
        }

        const [existingContacts, existingAddresses] = await Promise.all([
          laundryDb.customerContacts.where("customerId").equals(input.id).toArray(),
          laundryDb.customerAddresses.where("customerId").equals(input.id).toArray(),
        ]);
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

        const existingAddressById = new Map<string, CustomerAddress>(
          existingAddresses.map((address) => [address.id, address]),
        );
        const keptAddressIds = new Set(addresses.map((address) => address.id));
        const removedAddresses = existingAddresses.filter(
          (address) => !keptAddressIds.has(address.id),
        );
        if (removedAddresses.length > 0) {
          await laundryDb.customerAddresses.bulkDelete(
            removedAddresses.map((address) => address.id),
          );
        }

        const updatedAddresses: CustomerAddress[] = addresses.map((address) => {
          const before = existingAddressById.get(address.id);
          return {
            id: address.id,
            customerId: input.id as string,
            label: address.label,
            line1: address.line1,
            line2: address.line2,
            city: address.city,
            region: address.region,
            postalCode: address.postalCode,
            notes: address.notes,
            isPrimary: address.isPrimary,
            createdAt: before?.createdAt ?? now,
            updatedAt: now,
          };
        });
        if (updatedAddresses.length > 0) {
          await laundryDb.customerAddresses.bulkPut(updatedAddresses);
        }

        const updated: Customer = {
          ...existing,
          name,
          email: email === "" ? null : email,
          notes: notes === "" ? null : notes,
          updatedAt: now,
        };
        await laundryDb.customers.put(updated);
        return updated;
      }

      const created: Customer = {
        id: newId(ID_PREFIX.customer),
        name,
        email: email === "" ? null : email,
        notes: notes === "" ? null : notes,
        loyaltyPoints: 0,
        creditBalance: 0,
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

      if (addresses.length > 0) {
        await laundryDb.customerAddresses.bulkPut(
          addresses.map((address) => ({
            id: address.id,
            customerId: created.id,
            label: address.label,
            line1: address.line1,
            line2: address.line2,
            city: address.city,
            region: address.region,
            postalCode: address.postalCode,
            notes: address.notes,
            isPrimary: address.isPrimary,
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
  await assertPermission("customers.manage");
  await laundryDb.transaction("rw", laundryDb.customers, async () => {
    const customer = await laundryDb.customers.get(id);
    if (!customer || customer.deletedAt !== null) {
      throw new Error("This customer no longer exists.");
    }
    const now = new Date().toISOString();
    await laundryDb.customers.put({ ...customer, deletedAt: now, updatedAt: now });
  });
}
