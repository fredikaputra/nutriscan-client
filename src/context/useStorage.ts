import { useContext } from "react";
import { StorageContext } from "./storage-context";

export function useStorage() {
  const context = useContext(StorageContext);
  if (!context) throw new Error("useStorage must be used inside StorageProvider.");
  return context;
}
