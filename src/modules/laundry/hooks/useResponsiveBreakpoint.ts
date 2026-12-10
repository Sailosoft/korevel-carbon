"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";

export type ResponsiveBreakpoint = {
  mounted: boolean;
  isPhone: boolean;
  isTablet: boolean;
  isMedium: boolean;
  isDesktop: boolean;
  isWide: boolean;
};

const emptySubscribe = () => () => {};

/**
 * Resolves the laundry layout breakpoint after hydration so callers can avoid
 * rendering a desktop grid on a phone (or the reverse) for the first frame.
 */
export function useResponsiveBreakpoint(): ResponsiveBreakpoint {
  const theme = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const isPhoneQuery = useMediaQuery(theme.breakpoints.down("sm"));
  const isTabletQuery = useMediaQuery(theme.breakpoints.between("sm", "md"));
  const isMediumQuery = useMediaQuery(theme.breakpoints.between("md", "lg"));
  const isDesktopQuery = useMediaQuery(theme.breakpoints.up("lg"));
  const isWideQuery = useMediaQuery(theme.breakpoints.up("xl"));

  return {
    mounted,
    isPhone: mounted && isPhoneQuery,
    isTablet: mounted && isTabletQuery,
    isMedium: mounted && isMediumQuery,
    isDesktop: mounted && isDesktopQuery,
    isWide: mounted && isWideQuery,
  };
}
