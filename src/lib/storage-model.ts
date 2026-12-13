import { z } from "zod";

export const PROFILE_STORAGE_KEY = "nutriscan_profile";
export const HISTORY_STORAGE_KEY = "nutriscan_history";
export const MAX_HISTORY_ITEMS = 200;

export const dietaryProfileSchema = z.object({
  allergens: z.array(z.string().trim().min(1)),
  dietaryRules: z.array(z.string().trim().min(1)),
  avoidIngredients: z.array(z.string().trim().min(1)),
});

const imageUrlSchema = z
  .string()
  .url()
  .refine((value) => !value.toLowerCase().startsWith("data:"), "Image data URLs are not stored.");

export const scanHistoryEntrySchema = z.object({
  id: z.string().min(1),
  barcode: z.string().nullable().optional().transform((value) => value ?? null),
  productName: z.string().min(1),
  brand: z.string().nullable().optional().transform((value) => value ?? null),
  imageUrl: imageUrlSchema.nullable().optional().transform((value) => value ?? null),
  sourceType: z.enum(["BARCODE", "SEARCH", "OCR", "MANUAL"]),
  safetyVerdict: z.enum(["SAFE", "CAUTION", "AVOID"]),
  healthScore: z.number().int().min(0).max(100),
  flaggedIngredients: z.array(z.string()),
  additives: z.array(z.string()),
  healthierSwaps: z.array(z.string()),
  summary: z.string(),
  scannedAt: z.string().datetime(),
});

export const historySchema = z.array(scanHistoryEntrySchema);

export const transferBundleSchema = z.object({
  profile: dietaryProfileSchema,
  history: historySchema,
});

export type DietaryProfile = z.infer<typeof dietaryProfileSchema>;
export type ScanHistoryEntry = z.infer<typeof scanHistoryEntrySchema>;
export type TransferBundle = z.infer<typeof transferBundleSchema>;
export type ProfileImportMode = "replace" | "merge";

export const EMPTY_DIETARY_PROFILE: DietaryProfile = {
  allergens: [],
  dietaryRules: [],
  avoidIngredients: [],
};

function profileItemKey(value: string): string {
  return value.normalize("NFKC").trim().toLowerCase();
}

function mergeProfileLists(current: string[], incoming: string[]): string[] {
  const items = new Map(current.map((item) => [profileItemKey(item), item.trim()]));
  for (const item of incoming) {
    const key = profileItemKey(item);
    if (key && !items.has(key)) items.set(key, item.trim());
  }
  return [...items.values()];
}

export function normalizeProfile(profile: DietaryProfile): DietaryProfile {
  const parsed = dietaryProfileSchema.parse(profile);
  return {
    allergens: parsed.allergens,
    dietaryRules: parsed.dietaryRules,
    avoidIngredients: parsed.avoidIngredients,
  };
}

export function mergeProfiles(current: DietaryProfile, incoming: DietaryProfile): DietaryProfile {
  return {
    allergens: mergeProfileLists(current.allergens, incoming.allergens),
    dietaryRules: mergeProfileLists(current.dietaryRules, incoming.dietaryRules),
    avoidIngredients: mergeProfileLists(current.avoidIngredients, incoming.avoidIngredients),
  };
}

export function capHistory(history: ScanHistoryEntry[]): ScanHistoryEntry[] {
  return [...history]
    .sort((left, right) => Date.parse(right.scannedAt) - Date.parse(left.scannedAt))
    .slice(0, MAX_HISTORY_ITEMS);
}

export function mergeHistory(current: ScanHistoryEntry[], incoming: ScanHistoryEntry[]): ScanHistoryEntry[] {
  const entries = new Map(current.map((entry) => [entry.id, entry]));
  for (const entry of incoming) entries.set(entry.id, entry);
  return capHistory([...entries.values()]);
}

export function encodeDietaryProfile(profile: DietaryProfile): string {
  const normalized = normalizeProfile(profile);
  const bytes = new TextEncoder().encode(JSON.stringify(normalized));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function decodeDietaryProfile(token: string): DietaryProfile | null {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;

  try {
    const base64 = token.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    const decoded: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    const parsed = dietaryProfileSchema.safeParse(decoded);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
