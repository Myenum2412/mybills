"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { useAuth } from "@/components/AuthProvider";
import type { ToastTone } from "@/components/AppProvider";
import { api, ApiError, getErrorMessage } from "@/lib/api";
import { loadCustomers } from "@/lib/customers";
import { getDropdownOptions } from "@/lib/dropdown-options";
import { todayParam } from "@/lib/format";
import { loadStockItems } from "@/lib/stocks";
import { type Bill } from "@/lib/types";
import {
  formatInvoiceWhatsAppMessage,
  loadWhatsAppSettings,
} from "@/lib/whatsapp-config";

import { IconX } from "./Icons";

interface BillModalProps {
  bill: Bill | null;
  onClose: () => void;
  onSaved: (message: string, tone?: ToastTone) => void;
}

export default function BillModal({ bill, onClose, onSaved }: BillModalProps) {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  const activeOrgName = auth?.organizations.find((o) => o.id === orgId)?.name;

  const initialWaSettings = useMemo(
    () => (bill ? { autoSendOnCreate: false, defaultPhone: "" } : loadWhatsAppSettings(orgId)),
    [bill, orgId],
  );
  const customers = useMemo(
    () => (bill ? [] : loadCustomers(orgId).filter((c) => c.customerName.trim())),
    [bill, orgId],
  );
  const stockItems = useMemo(
    () => (bill ? [] : loadStockItems(orgId).filter((s) => s.itemName.trim())),
    [bill, orgId],
  );
  const categoryOptions = useMemo(
    () => getDropdownOptions(orgId, "invoiceCategories"),
    [orgId],
  );

  const [selectedStockId, setSelectedStockId] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");

  const [title, setTitle] = useState(bill?.title ?? "");
  const [vendor, setVendor] = useState(bill?.vendor ?? "");
  const [amount, setAmount] = useState(bill ? String(bill.amount) : "");
  const [category, setCategory] = useState(bill?.category ?? "Utilities");
  const mergedCategoryOptions = useMemo(() => {
    const trimmed = category.trim();
    if (trimmed && !categoryOptions.includes(trimmed)) {
      return [trimmed, ...categoryOptions];
    }
    return categoryOptions;
  }, [category, categoryOptions]);
  const [dueDate, setDueDate] = useState(bill?.dueDate ?? todayParam());
  const [notes, setNotes] = useState(bill?.notes ?? "");
  const [paid, setPaid] = useState(bill ? bill.status === "paid" : false);
  const [autoSendWhatsApp, setAutoSendWhatsApp] = useState(
    initialWaSettings.autoSendOnCreate,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    titleRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: Record<string, string> = {};
    if (!title.trim()) nextErrors.title = "Give this bill a title";
    const numericAmount = Number(amount);
    if (!amount.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      nextErrors.amount = "Enter an amount greater than 0";
    }
    if (!dueDate) nextErrors.dueDate = "Pick a due date";

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setFormError(null);
      return;
    }

    setSubmitting(true);
    setErrors({});
    setFormError(null);

    const payload = {
      title: title.trim(),
      vendor: vendor.trim(),
      amount: numericAmount,
      category: category.trim() || "Other",
      dueDate,
      notes: notes.trim(),
      paid,
    };

    try {
      if (bill) {
        await api.updateBill(bill.id, payload);
        onSaved("Bill updated");
      } else {
        const created = await api.createBill(payload);
        const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);
        const vendorMatch = customers.find(
          (c) =>
            c.customerName.trim().toLowerCase() === vendor.trim().toLowerCase(),
        );
        const targetWhatsAppPhone =
          selectedCustomer?.phone.trim() ||
          vendorMatch?.phone.trim() ||
          initialWaSettings.defaultPhone.trim();

        if (autoSendWhatsApp && targetWhatsAppPhone) {
          try {
            const res = await fetch("/api/whatsapp/send", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "same-origin",
              body: JSON.stringify({
                phone: targetWhatsAppPhone,
                message: formatInvoiceWhatsAppMessage(created, activeOrgName),
              }),
            });
            if (res.ok) {
              onSaved("Invoice created and sent on WhatsApp");
            } else {
              const data = (await res.json().catch(() => ({}))) as {
                error?: string;
              };
              onSaved(
                `Invoice saved, but WhatsApp send failed: ${data.error || "unable to send"}`,
                "error",
              );
            }
          } catch {
            onSaved(
              "Invoice saved, but couldn't reach the WhatsApp service",
              "error",
            );
          }
        } else if (autoSendWhatsApp) {
          onSaved(
            "Invoice added — select a customer with a phone or set a default WhatsApp number in Settings to auto-send",
          );
        } else {
          onSaved("Bill added");
        }
      }
    } catch (error) {
      if (error instanceof ApiError && error.field) {
        setErrors({ [error.field]: error.message });
      } else {
        setFormError(getErrorMessage(error));
      }
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bill-modal-title"
      >
        <div className="modal-head">
          <div>
            <p className="eyebrow">{bill ? "Edit" : "New"}</p>
            <h2 id="bill-modal-title">{bill ? "Edit bill" : "Add a bill"}</h2>
            <p className="modal-sub">
              {bill
                ? "Update the details or change its payment status."
                : "Track a recurring or one-off payment."}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close dialog"
            disabled={submitting}
          >
            <IconX width={18} height={18} />
          </button>
        </div>

        <form className="bill-form" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div className="form-error-banner" role="alert">
              {formError}
            </div>
          )}

          {!bill && (stockItems.length > 0 || customers.length > 0) && (
            <div className="field-row">
              {stockItems.length > 0 && (
                <div className="field">
                  <label htmlFor="bill-stock-pick">
                    Item from Stocks{" "}
                    <span className="label-optional">auto-fill</span>
                  </label>
                  <select
                    id="bill-stock-pick"
                    value={selectedStockId}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      setSelectedStockId(nextId);
                      const item = stockItems.find((s) => s.id === nextId);
                      if (!item) return;
                      setTitle(item.itemName);
                      const rate =
                        item.sellingRate.trim() || item.purchaseRate.trim();
                      if (rate) setAmount(rate);
                      if (item.category.trim()) setCategory(item.category.trim());
                      if (!vendor.trim() && item.brand.trim()) {
                        setVendor(item.brand.trim());
                      }
                      const detailParts = [
                        item.sku ? `SKU: ${item.sku}` : "",
                        item.unit ? `Unit: ${item.unit}` : "",
                        item.gstPercentage ? `GST: ${item.gstPercentage}%` : "",
                      ].filter(Boolean);
                      if (detailParts.length > 0) {
                        setNotes(detailParts.join(" · "));
                      }
                      setErrors((prev) => ({
                        ...prev,
                        title: "",
                        amount: "",
                      }));
                    }}
                  >
                    <option value="">Select stock item…</option>
                    {stockItems.map((item) => {
                      const rate =
                        item.sellingRate.trim() || item.purchaseRate.trim();
                      return (
                        <option key={item.id} value={item.id}>
                          {item.itemName}
                          {rate ? ` (₹${rate})` : ""}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {customers.length > 0 && (
                <div className="field">
                  <label htmlFor="bill-customer-pick">
                    Customer{" "}
                    <span className="label-optional">auto-fill</span>
                  </label>
                  <select
                    id="bill-customer-pick"
                    value={selectedCustomerId}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      setSelectedCustomerId(nextId);
                      const cust = customers.find((c) => c.id === nextId);
                      if (!cust) return;
                      setVendor(cust.customerName);
                    }}
                  >
                    <option value="">Select customer…</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.customerName}
                        {c.phone ? ` · ${c.phone}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="field field-full">
            <label htmlFor="bill-title">Title</label>
            <input
              ref={titleRef}
              id="bill-title"
              name="title"
              type="text"
              placeholder="e.g. Electricity bill"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? "bill-title-error" : undefined}
            />
            {errors.title && (
              <p className="field-error" id="bill-title-error">
                {errors.title}
              </p>
            )}
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="bill-vendor">Vendor</label>
              <input
                id="bill-vendor"
                name="vendor"
                type="text"
                list={!bill && customers.length > 0 ? "bill-customer-options" : undefined}
                placeholder="e.g. City Power"
                value={vendor}
                onChange={(event) => {
                  setVendor(event.target.value);
                }}
                maxLength={120}
                aria-invalid={Boolean(errors.vendor)}
              />
              {!bill && customers.length > 0 && (
                <datalist id="bill-customer-options">
                  {customers.map((c) => (
                    <option key={c.id} value={c.customerName} />
                  ))}
                </datalist>
              )}
              {errors.vendor && <p className="field-error">{errors.vendor}</p>}
            </div>
            <div className="field">
              <label htmlFor="bill-amount">Amount</label>
              <div className="input-affix">
                <span aria-hidden="true">₹</span>
                <input
                  id="bill-amount"
                  name="amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  aria-invalid={Boolean(errors.amount)}
                  aria-describedby={errors.amount ? "bill-amount-error" : undefined}
                />
              </div>
              {errors.amount && (
                <p className="field-error" id="bill-amount-error">
                  {errors.amount}
                </p>
              )}
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="bill-category">Category</label>
              <select
                id="bill-category"
                name="category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                aria-invalid={Boolean(errors.category)}
              >
                {mergedCategoryOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              {errors.category && (
                <p className="field-error">{errors.category}</p>
              )}
            </div>
            <div className="field">
              <label htmlFor="bill-due-date">Due date</label>
              <input
                id="bill-due-date"
                name="dueDate"
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                aria-invalid={Boolean(errors.dueDate)}
                aria-describedby={errors.dueDate ? "bill-due-error" : undefined}
              />
              {errors.dueDate && (
                <p className="field-error" id="bill-due-error">
                  {errors.dueDate}
                </p>
              )}
            </div>
          </div>

          <div className="field field-full">
            <label htmlFor="bill-notes">
              Notes <span className="label-optional">optional</span>
            </label>
            <textarea
              id="bill-notes"
              name="notes"
              rows={2}
              placeholder="Account number, plan details, reminders…"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={2000}
              aria-invalid={Boolean(errors.notes)}
            />
            {errors.notes && <p className="field-error">{errors.notes}</p>}
          </div>

          <label className="paid-toggle">
            <input
              type="checkbox"
              checked={paid}
              onChange={(event) => setPaid(event.target.checked)}
            />
            <span className="switch" aria-hidden="true" />
            <span className="paid-toggle-text">
              <strong>{paid ? "Already paid" : "Not paid yet"}</strong>
              <small>
                {paid
                  ? "This bill will show as settled."
                  : "It will stay in your outstanding balance."}
              </small>
            </span>
          </label>

          {!bill && (
            <label className="paid-toggle">
              <input
                type="checkbox"
                checked={autoSendWhatsApp}
                onChange={(event) => setAutoSendWhatsApp(event.target.checked)}
              />
              <span className="switch" aria-hidden="true" />
              <span className="paid-toggle-text">
                <strong>Send on WhatsApp automatically</strong>
                <small>
                  {autoSendWhatsApp
                    ? "Sends invoice details to the customer or default WhatsApp number right after saving."
                    : "Save invoice only without sending a WhatsApp message."}
                </small>
              </span>
            </label>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting
                ? "Saving…"
                : bill
                  ? "Save changes"
                  : "Add bill"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
