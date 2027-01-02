// Shared branding utilities for all exported & printed documents
// Uses the exact same banner image used in emails (/email-header.jpg).

export const HEADER_IMAGE_PATH = '/email-header.jpg';
export const HEADER_IMAGE_ASPECT = 1120 / 352; // ~3.18:1

let cachedBytes: Uint8Array | null = null;
let cachedDataUrl: string | null = null;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
  }
  return btoa(binary);
}

/**
 * Fetches and caches /email-header.jpg as raw bytes (for .docx) and a JPEG data URL (for jsPDF).
 */
export async function loadHeaderBanner(): Promise<{
  bytes: Uint8Array | null;
  dataUrl: string | null;
}> {
  if (cachedBytes && cachedDataUrl) {
    return { bytes: cachedBytes, dataUrl: cachedDataUrl };
  }

  try {
    const res = await fetch(HEADER_IMAGE_PATH, { cache: 'force-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buffer = await res.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const dataUrl = `data:image/jpeg;base64,${bytesToBase64(bytes)}`;
    cachedBytes = bytes;
    cachedDataUrl = dataUrl;
    return { bytes, dataUrl };
  } catch (err) {
    console.warn('Could not load header banner image for document export:', err);
    return { bytes: null, dataUrl: null };
  }
}

export function formatAdminFooterText(adminName?: string, adminEmail?: string): string {
  const cleanName = (adminName || 'Administrator').trim();
  const cleanEmail = (adminEmail || '').trim();
  if (cleanEmail) {
    return `Created by: ${cleanName}  |  Email: ${cleanEmail}`;
  }
  return `Created by: ${cleanName}`;
}
