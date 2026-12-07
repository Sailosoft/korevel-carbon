import type { Customer, CustomerContact } from "../../db/types";

export type ContactInput = {
  id?: string;
  contactNumber: string;
  isMain: boolean;
};

export type CustomerInput = {
  id?: string;
  name: string;
  contacts: ContactInput[];
};

export type CustomerFilters = {
  search: string;
};

export type CustomerWithContacts = Customer & {
  contacts: CustomerContact[];
};

export type CustomerOption = {
  value: string;
  label: string;
};
