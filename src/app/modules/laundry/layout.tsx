import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import {
  LaundryAppShell,
  LaundryBootstrap,
  LaundryThemeProvider,
} from "@/modules/laundry";

export const metadata: Metadata = {
  title: "Laundry Ops",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#eef7f5",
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
