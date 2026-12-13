// Job data handed over from the Chrome extension. The extension opens
// /saved-jobs/new#capture=<base64url JSON>. The part after "#" is never sent to any
// server, so the job text goes straight from the extension to this browser tab.

import { z } from "zod";

export const captureSchema = z.object({
  v: z.literal(1),
  title: z.string().max(300).default(""),
  company: z.string().max(300).default(""),
  location: z.string().max(300).default(""),
  description: z.string().max(100_000).default(""),
  jobUrl: z.string().max(2000).default(""),
  applicationUrl: z.string().max(2000).default(""),
});

export type CapturePayload = z.infer<typeof captureSchema>;

export function encodeCapture(payload: CapturePayload): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeCapture(hash: string): CapturePayload | null {
  const match = hash.match(/(?:^#|&)capture=([A-Za-z0-9_-]+)/);
  if (!match) return null;
  try {
    const b64 = match[1].replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed = captureSchema.safeParse(JSON.parse(new TextDecoder().decode(bytes)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
