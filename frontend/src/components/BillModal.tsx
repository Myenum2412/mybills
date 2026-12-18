"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { api, ApiError, getErrorMessage } from "@/lib/api";
import { todayParam } from "@/lib/format";
import { CATEGORIES, type Bill } from "@/lib/types";

import { IconX } from "./Icons";

interface BillModalProps {
  bill: Bill | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export default function BillModal({ bill, onClose, onSaved }: BillModalProps) {
  const [title, setTitle] = useState(bill?.title ?? "");
  const [vendor, setVendor] = useState(bill?.vendor ?? "");
  const [amount, setAmount] = useState(bill ? String(bill.amount) : "");
  const [category, setCategory] = useState(bill?.category ?? "Utilities");
  const [dueDate, setDueDate] = useState(bill?.dueDate ?? todayParam());
  const [notes, setNotes] = useState(bill?.notes ?? "");
  const [paid, setPaid] = useState(bill ? bill.status === "paid" : false);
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
        await api.createBill(payload);
        onSaved("Bill added");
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
                placeholder="e.g. City Power"
                value={vendor}
                onChange={(event) => setVendor(event.target.value)}
                maxLength={120}
                aria-invalid={Boolean(errors.vendor)}
              />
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
              <input
                id="bill-category"
                name="category"
                type="text"
                list="bill-category-options"
                placeholder="Other"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                maxLength={60}
                aria-invalid={Boolean(errors.category)}
              />
              <datalist id="bill-category-options">
                {CATEGORIES.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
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
