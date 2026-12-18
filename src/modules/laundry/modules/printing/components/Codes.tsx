"use client";

import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";

export function QrCodeSvg({ value, size = 120 }: { value: string; size?: number }) {
  const [src, setSrc] = useState<string>("");
  useEffect(() => {
    let cancelled = false;
    import("qrcode")
      .then((mod) => mod.default.toDataURL(value, { margin: 1, width: size, errorCorrectionLevel: "M" }))
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setSrc("");
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);
  if (!src) return <Box sx={{ width: size, height: size, bgcolor: "grey.100" }} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={`QR ${value}`} width={size} height={size} style={{ display: "block" }} />;
}

export function BarcodeSvg({
  value,
  height = 42,
  width = 2,
}: {
  value: string;
  height?: number;
  width?: number;
}) {
  const ref = useRef<SVGSVGElement | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!ref.current) return;
    import("jsbarcode")
      .then((mod) => {
        if (cancelled || !ref.current) return;
        mod.default(ref.current, value, {
          format: "CODE128",
          displayValue: true,
          fontSize: 10,
          textMargin: 2,
          height,
          width,
          margin: 2,
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [value, height, width]);
  return <svg ref={ref} aria-label={`Barcode ${value}`} />;
}
