"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrCode({ value, size = 240 }: { value: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(value, { margin: 1, width: size * 2, color: { dark: "#14101F", light: "#FFFFFF" } })
      .then(setSrc)
      .catch(() => setSrc(null));
  }, [value, size]);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={`QR code para entrar: ${value}`} width={size} height={size} className="rounded-xl bg-white p-2" />
  ) : (
    <div style={{ width: size, height: size }} className="rounded-xl bg-white/80" />
  );
}
