import type { Customer, CustomerAddress, CustomerContact } from "../../db/types";

export type ContactInput = {
  id?: string;
  contactNumber: string;
  isMain: boolean;
};

export type AddressInput = {
  id?: string;
  label: string;
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  notes: string;
  isPrimary: boolean;
};

export type CustomerInput = {
  id?: string;
  name: string;
  email?: string;
  notes?: string;
  contacts: ContactInput[];
  addresses: AddressInput[];
};

export type CustomerFilters = {
  search: string;
};

export type CustomerWithContacts = Customer & {
  contacts: CustomerContact[];
};

export type CustomerWithAddresses = Customer & {
  addresses: CustomerAddress[];
};

export type CustomerOption = {
  value: string;
  label: string;
};
