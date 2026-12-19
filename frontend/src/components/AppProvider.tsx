"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { api, getErrorMessage } from "@/lib/api";
import type { Bill } from "@/lib/types";

import BillModal from "./BillModal";
import Toast from "./Toast";

export type ToastTone = "success" | "error";

export interface ToastData {
  id: number;
  message: string;
  tone: ToastTone;
}

interface AppContextValue {
  /** Bumped whenever bills change so pages know to re-fetch. */
  version: number;
  refresh: () => void;
  openNewBill: () => void;
  openEditBill: (bill: Bill) => void;
  notify: (message: string, tone?: ToastTone) => void;
  setPaid: (bill: Bill, paid: boolean) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside <AppProvider>");
  return value;
}

type ModalState = { open: false } | { open: true; bill: Bill | null };

export default function AppProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [modal, setModal] = useState<ModalState>({ open: false });
  const [toast, setToast] = useState<ToastData | null>(null);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const notify = useCallback((message: string, tone: ToastTone = "success") => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const openNewBill = useCallback(() => {
    setModal({ open: true, bill: null });
  }, []);

  const openEditBill = useCallback((bill: Bill) => {
    setModal({ open: true, bill });
  }, []);

  const closeModal = useCallback(() => setModal({ open: false }), []);

  const handleSaved = useCallback(
    (message: string, tone: ToastTone = "success") => {
      setModal({ open: false });
      refresh();
      notify(message, tone);
    },
    [refresh, notify],
  );

  const setPaid = useCallback(
    async (bill: Bill, paid: boolean) => {
      try {
        await api.updateBill(bill.id, { paid });
        refresh();
        notify(
          paid
            ? `"${bill.title}" marked as paid`
            : `"${bill.title}" marked as unpaid`,
        );
      } catch (error) {
        notify(getErrorMessage(error), "error");
      }
    },
    [refresh, notify],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      version,
      refresh,
      openNewBill,
      openEditBill,
      notify,
      setPaid,
    }),
    [version, refresh, openNewBill, openEditBill, notify, setPaid],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      {modal.open && (
        <BillModal bill={modal.bill} onClose={closeModal} onSaved={handleSaved} />
      )}
      {toast && <Toast toast={toast} onDismiss={dismissToast} />}
    </AppContext.Provider>
  );
}
