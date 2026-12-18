import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type SnackbarSeverity = "success" | "info" | "warning" | "error";

type SnackbarMessage = {
  message: string;
  severity: SnackbarSeverity;
};

type UiState = {
  snackbar: SnackbarMessage | null;
  sidebarCollapsed: boolean;
  fulfillmentViewMode: "table" | "board";
  notify: (message: string, severity?: SnackbarSeverity) => void;
  dismiss: () => void;
  toggleSidebarCollapsed: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setFulfillmentViewMode: (mode: "table" | "board") => void;
};

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      snackbar: null,
      sidebarCollapsed: false,
      fulfillmentViewMode: "table",
      notify: (message, severity = "success") => set({ snackbar: { message, severity } }),
      dismiss: () => set({ snackbar: null }),
      toggleSidebarCollapsed: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      setFulfillmentViewMode: (fulfillmentViewMode) => set({ fulfillmentViewMode }),
    }),
    {
      name: "laundry-ui",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        fulfillmentViewMode: state.fulfillmentViewMode,
      }),
      skipHydration: true,
    },
  ),
);
