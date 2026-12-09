export { CustomersPage } from "./components/CustomersPage";
export { CustomerDialog } from "./components/CustomerDialog";
export {
  useAllCustomerAddresses,
  useAllCustomerContacts,
  useCustomerAddresses,
  useCustomerOptions,
  useCustomers,
  usePrimaryCustomerAddress,
} from "./hooks/useCustomers";
export { deleteCustomer, saveCustomer } from "./services/customerService";
export {
  addressLabel,
  groupAddressesByCustomer,
  groupContactsByCustomer,
  mainContactOf,
  primaryAddressOf,
} from "./services/customerStats";
export type {
  AddressInput,
  ContactInput,
  CustomerInput,
  CustomerOption,
  CustomerWithAddresses,
} from "./types";
