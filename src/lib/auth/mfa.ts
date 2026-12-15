import { generateSecret, generateURI, verifySync } from "otplib";
import QRCode from "qrcode";

export function newMfaSecret() {
  return generateSecret();
}

export async function mfaQrDataUrl(secret: string, email: string) {
  const uri = generateURI({ issuer: "Operation Unchunk", label: email, secret });
  return QRCode.toDataURL(uri);
}

export function verifyMfaCode(secret: string, code: string): boolean {
  const clean = (code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return false;
  try {
    const r = verifySync({ secret, token: clean, epochTolerance: 30 } as never) as unknown;
    return typeof r === "boolean" ? r : !!(r as { valid?: boolean })?.valid;
  } catch {
    return false;
  }
}
