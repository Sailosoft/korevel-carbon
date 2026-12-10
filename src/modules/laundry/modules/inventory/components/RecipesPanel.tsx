"use client";

import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Item, Service, ServiceConsumable } from "../../../db/types";
import { formatQuantity } from "../../../lib/format";
import { EmptyState } from "../../../shared/components/EmptyState";
import { SectionCard } from "../../../shared/components/SectionCard";
import { ITEM_UNIT_LABEL } from "../../catalog/types";

type RecipesPanelProps = {
  services: Service[];
  consumablesByService: Map<string, ServiceConsumable[]>;
  itemsById: Map<string, Item>;
};

export function RecipesPanel({ services, consumablesByService, itemsById }: RecipesPanelProps) {
  if (services.length === 0) {
    return (
      <SectionCard>
        <EmptyState
          title="No services"
          description="Create services and attach recipe items to see consumption here."
        />
      </SectionCard>
    );
  }

  return (
    <Stack spacing={2}>
      {services.map((service) => {
        const recipe = consumablesByService.get(service.id) ?? [];
        return (
          <SectionCard key={service.id} sx={{ p: 2.5 }}>
            <Stack spacing={1.5}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "baseline", justifyContent: "space-between" }}>
                <Typography variant="h6" component="h2">
                  {service.name}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {recipe.length} item(s)
                </Typography>
              </Stack>
              <Divider />
              {recipe.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No recipe. This service does not consume stock.
                </Typography>
              ) : (
                <Stack spacing={1}>
                  {recipe.map((consumable) => {
                    const item = itemsById.get(consumable.itemId);
                    return (
                      <Stack
                        key={consumable.id}
                        direction={{ xs: "column", sm: "row" }}
                        spacing={{ xs: 0.25, sm: 1 }}
                        sx={{ justifyContent: "space-between" }}
                      >
                        <Typography variant="body2">{item?.name ?? "Unknown item"}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {item
                            ? formatQuantity(consumable.quantity, ITEM_UNIT_LABEL[item.unit])
                            : consumable.quantity}{" "}
                          per service
                        </Typography>
                      </Stack>
                    );
                  })}
                </Stack>
              )}
            </Stack>
          </SectionCard>
        );
      })}
    </Stack>
  );
}
