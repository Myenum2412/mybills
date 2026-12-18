"use client";

import { useEffect } from "react";

import type { ToastData } from "./AppProvider";
import { IconCheckCircle, IconAlert, IconX } from "./Icons";

interface ToastProps {
  toast: ToastData;
  onDismiss: () => void;
}

export default function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 4200);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  return (
    <div
      className={`toast toast-${toast.tone}`}
      role={toast.tone === "error" ? "alert" : "status"}
      aria-live="polite"
    >
      <span className="toast-icon">
        {toast.tone === "error" ? (
          <IconAlert width={18} height={18} />
        ) : (
          <IconCheckCircle width={18} height={18} />
        )}
      </span>
      <span className="toast-message">{toast.message}</span>
      <button
        type="button"
        className="toast-close"
        onClick={onDismiss}
        aria-label="Dismiss notification"
      >
        <IconX width={14} height={14} />
      </button>
    </div>
  );
}
