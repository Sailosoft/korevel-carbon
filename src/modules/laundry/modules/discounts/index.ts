export { DiscountsPage } from "./components/DiscountsPage";
export { DiscountDialog } from "./components/DiscountDialog";
export {
  useActiveValidDiscounts,
  useDiscountTargets,
  useDiscountTargetsMap,
  useDiscounts,
} from "./hooks/useDiscounts";
export {
  archiveDiscount,
  saveDiscount,
  setDiscountActive,
} from "./services/discountService";
export {
  discountUsageLabel,
  discountValidityLabel,
  filterDiscounts,
  isDiscountCurrentlyValid,
  sortDiscountsByCode,
} from "./services/discountStats";
export {
  DISCOUNT_SCOPE_LABEL,
  DISCOUNT_SCOPES,
  DISCOUNT_TYPE_LABEL,
  DISCOUNT_TYPES,
  type DiscountInput,
  type DiscountTargets,
} from "./types";
