import { useEffect, useState, type ReactNode } from "react";
import { z } from "zod";
import { StorageContext } from "./storage-context";
import {
  EMPTY_DIETARY_PROFILE,
  HISTORY_STORAGE_KEY,
  PROFILE_STORAGE_KEY,
  capHistory,
  decodeDietaryProfile,
  dietaryProfileSchema,
  historySchema,
  mergeHistory,
  mergeProfiles,
  normalizeProfile,
  scanHistoryEntrySchema,
  transferBundleSchema,
  type DietaryProfile,
  type ProfileImportMode,
  type ScanHistoryEntry,
} from "../lib/storage-model";

type StorageRead<T> = {
  value: T;
  warning: string | null;
};

function readStoredValue<T>(key: string, schema: z.ZodType<T>, fallback: T): StorageRead<T> {
  try {
    const stored = window.localStorage.getItem(key);
    if (stored === null) return { value: fallback, warning: null };

    const parsedJson: unknown = JSON.parse(stored);
    const parsed = schema.safeParse(parsedJson);
    if (!parsed.success) {
      return { value: fallback, warning: "Saved data was invalid and has been reset." };
    }

    return { value: parsed.data, warning: null };
  } catch (error) {
    console.error(`Could not read local storage key ${key}.`, error);
    return { value: fallback, warning: "Saved data is unavailable in this browser." };
  }
}

function loadInitialState() {
  const profile = readStoredValue(
    PROFILE_STORAGE_KEY,
    dietaryProfileSchema,
    EMPTY_DIETARY_PROFILE,
  );
  const history = readStoredValue(HISTORY_STORAGE_KEY, historySchema, []);

  return {
    profile: profile.value,
    history: capHistory(history.value),
    storageWarning: [profile.warning, history.warning].filter(Boolean).join(" ") || null,
  };
}

export function StorageProvider({ children }: { children: ReactNode }) {
  const [initialState] = useState(loadInitialState);
  const [profile, setProfile] = useState(initialState.profile);
  const [history, setHistory] = useState(initialState.history);
  const [storageWarning] = useState(initialState.storageWarning);
  const [pendingSharedProfile, setPendingSharedProfile] = useState<DietaryProfile | null>(() => {
    const token = new URL(window.location.href).searchParams.get("profile");
    return token === null ? null : decodeDietaryProfile(token);
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch (error) {
      console.error("Could not persist NutriScan data in local storage.", error);
    }
  }, [profile, history]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("profile")) return;

    url.searchParams.delete("profile");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const updateProfile = (nextProfile: DietaryProfile) => {
    setProfile(normalizeProfile(nextProfile));
  };

  const addScanToHistory = (entry: ScanHistoryEntry) => {
    const parsed = scanHistoryEntrySchema.parse(entry);
    setHistory((current) => capHistory([parsed, ...current]));
  };

  const removeScanFromHistory = (id: string) => {
    setHistory((current) => current.filter((entry) => entry.id !== id));
  };

  const acceptSharedProfile = (mode: ProfileImportMode) => {
    if (!pendingSharedProfile) return;
    setProfile((current) =>
      mode === "merge" ? mergeProfiles(current, pendingSharedProfile) : pendingSharedProfile,
    );
    setPendingSharedProfile(null);
  };

  const restoreTransferBundle = (bundle: unknown, mode: ProfileImportMode = "replace") => {
    const parsed = transferBundleSchema.safeParse(bundle);
    if (!parsed.success) throw new TypeError("The transfer bundle is invalid.");

    setProfile((current) =>
      mode === "merge" ? mergeProfiles(current, parsed.data.profile) : parsed.data.profile,
    );
    setHistory((current) =>
      mode === "merge" ? mergeHistory(current, parsed.data.history) : capHistory(parsed.data.history),
    );
    setPendingSharedProfile(null);
  };

  return (
    <StorageContext.Provider
      value={{
        profile,
        history,
        storageWarning,
        pendingSharedProfile,
        updateProfile,
        addScanToHistory,
        removeScanFromHistory,
        acceptSharedProfile,
        dismissSharedProfile: () => setPendingSharedProfile(null),
        restoreTransferBundle,
      }}
    >
      {children}
    </StorageContext.Provider>
  );
}
