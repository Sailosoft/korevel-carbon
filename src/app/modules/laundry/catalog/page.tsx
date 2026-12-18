import { CatalogPage } from "@/modules/laundry";
import { RequirePermission } from "@/modules/laundry/shared/components/RequirePermission";

export default function LaundryCatalogPage() {
  return (
    <RequirePermission permission="catalog.view">
      <CatalogPage />
    </RequirePermission>
  );
}
