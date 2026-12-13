import { createContext } from "react";
import type {
  DietaryProfile,
  ProfileImportMode,
  ScanHistoryEntry,
} from "../lib/storage-model";

export type StorageContextValue = {
  profile: DietaryProfile;
  history: ScanHistoryEntry[];
  storageWarning: string | null;
  pendingSharedProfile: DietaryProfile | null;
  updateProfile: (profile: DietaryProfile) => void;
  addScanToHistory: (entry: ScanHistoryEntry) => void;
  removeScanFromHistory: (id: string) => void;
  acceptSharedProfile: (mode: ProfileImportMode) => void;
  dismissSharedProfile: () => void;
  restoreTransferBundle: (bundle: unknown, mode?: ProfileImportMode) => void;
};

export const StorageContext = createContext<StorageContextValue | null>(null);
