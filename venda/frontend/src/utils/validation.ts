/** Form checks. The server applies the same rules (backend/validation.py). Empty values pass. */

const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;
const WEBSITE = /^(?:https?:\/\/)?(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}(?::\d+)?(?:\/\S*)?$/;

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function isEmail(value?: string | null): boolean {
  const v = (value ?? "").trim();
  return !v || (v.length <= 254 && !v.includes("..") && EMAIL.test(v));
}

export function isPhone(value?: string | null): boolean {
  const v = (value ?? "").trim();
  const digits = v.replace(/\D/g, "").length;
  return !v || (/^\+?[\d\s().-]+$/.test(v) && digits >= 7 && digits <= 15);
}

export function isWebsite(value?: string | null): boolean {
  const v = (value ?? "").trim();
  return !v || WEBSITE.test(v);
}

/** A person's name: letters (any alphabet), no digits. */
export function isPersonName(value?: string | null): boolean {
  const v = (value ?? "").trim();
  return !v || (!/\d/.test(v) && (v.match(/\p{L}/gu) ?? []).length >= 2);
}

/** A profile link or user name. */
export function isSocial(value?: string | null): boolean {
  return !/\s/.test((value ?? "").trim());
}

export function isPastDate(value?: string | null): boolean {
  if (!value) return true;
  const date = new Date(value);
  const now = new Date();
  return !Number.isNaN(date.getTime()) && date <= now && date.getFullYear() >= now.getFullYear() - 120;
}

/** First translation key among failed checks, or null when everything passes. */
export function firstError(checks: [boolean, string][]): string | null {
  return checks.find(([ok]) => !ok)?.[1] ?? null;
}

/** Read an image chosen in a file input. Rejects with a translation key. */
export function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new Error("validation.imagetype"));
    if (file.size > MAX_IMAGE_BYTES) return reject(new Error("validation.imagesize"));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("validation.imagetype"));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      // The name and type can lie; only a picture that decodes is accepted.
      const img = new Image();
      img.onload = () => resolve(dataUrl);
      img.onerror = () => reject(new Error("validation.imagetype"));
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/** Shrink a photo so its longest side fits, as JPEG. Small pictures are returned as they are. */
export function shrinkImage(dataUrl: string, maxSide = 1800): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(dataUrl);
    img.onload = () => {
      const scale = maxSide / Math.max(img.naturalWidth, img.naturalHeight);
      if (scale >= 1) return resolve(dataUrl);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(dataUrl);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.9));
    };
    img.src = dataUrl;
  });
}
