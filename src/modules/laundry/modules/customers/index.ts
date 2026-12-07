export { CustomersPage } from "./components/CustomersPage";
export { CustomerDialog } from "./components/CustomerDialog";
export { useAllCustomerContacts, useCustomerOptions, useCustomers } from "./hooks/useCustomers";
export { deleteCustomer, saveCustomer } from "./services/customerService";
export { groupContactsByCustomer, mainContactOf } from "./services/customerStats";
export type { ContactInput, CustomerInput, CustomerOption } from "./types";
