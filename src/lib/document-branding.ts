// Shared branding utilities for all exported & printed documents.
// Generates a crisp high-res PNG of the official Competition Judge trophy logo
// for clean white letterhead headers across Word (.docx), PDF, and Print views.

export const HEADER_IMAGE_PATH = '/email-header.jpg';
export const HEADER_IMAGE_ASPECT = 1120 / 352;

// Formal navy rounded badge with gold trophy (matches the website navbar logo)
export const TROPHY_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#0f172a"/>
  <path d="M22 18h20v12c0 6.627-4.477 12-10 12s-10-5.373-10-12V18z" fill="#fbbf24"/>
  <path d="M22 22h-6v4c0 4.418 2.686 8 6 8v-3.5c-1.5-.3-2.5-2.1-2.5-4.5v-.5H22V22zm20 0h6v4c0 4.418-2.686 8-6 8v-3.5c1.5-.3 2.5-2.1 2.5-4.5v-.5H42V22z" fill="#fbbf24"/>
  <rect x="29" y="40" width="6" height="6" fill="#f59e0b"/>
  <rect x="22" y="46" width="20" height="5" rx="2.5" fill="#fbbf24"/>
</svg>`;

let cachedLogoBytes: Uint8Array | null = null;
let cachedLogoDataUrl: string | null = null;

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Renders the Competition Judge trophy SVG to a crisp 256×256 PNG (cached in memory).
 * Returns raw PNG bytes (for .docx ImageRun) and a PNG data URL (for jsPDF addImage).
 */
export async function loadTrophyLogo(): Promise<{
  bytes: Uint8Array | null;
  dataUrl: string | null;
}> {
  if (cachedLogoBytes && cachedLogoDataUrl) {
    return { bytes: cachedLogoBytes, dataUrl: cachedLogoDataUrl };
  }

  try {
    const svgBlob = new Blob([TROPHY_LOGO_SVG], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas 2D context unavailable');
          ctx.clearRect(0, 0, size, size);
          ctx.drawImage(img, 0, 0, size, size);
          resolve(canvas.toDataURL('image/png'));
        } catch (e) {
          reject(e);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    });

    const bytes = dataUrlToBytes(dataUrl);
    cachedLogoBytes = bytes;
    cachedLogoDataUrl = dataUrl;
    return { bytes, dataUrl };
  } catch (err) {
    console.warn('Could not render trophy logo PNG:', err);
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
