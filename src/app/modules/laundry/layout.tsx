import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  LaundryAppShell,
  LaundryBootstrap,
  LaundryThemeProvider,
} from "@/modules/laundry";

export const metadata: Metadata = {
  title: "Laundry Ops",
};

export default function LaundryLayout({ children }: { children: ReactNode }) {
  return (
    <LaundryThemeProvider>
      <LaundryBootstrap>
        <LaundryAppShell>{children}</LaundryAppShell>
      </LaundryBootstrap>
    </LaundryThemeProvider>
  );
}
