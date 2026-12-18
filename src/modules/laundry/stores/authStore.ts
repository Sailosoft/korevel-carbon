"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type AuthState = {
  currentUserId: string | null;
  hydrated: boolean;
  setCurrentUserId: (id: string | null) => void;
  setHydrated: (hydrated: boolean) => void;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      currentUserId: null,
      hydrated: false,
      setCurrentUserId: (currentUserId) => set({ currentUserId }),
      setHydrated: (hydrated) => set({ hydrated }),
    }),
    {
      name: "laundry-auth",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ currentUserId: state.currentUserId }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);
