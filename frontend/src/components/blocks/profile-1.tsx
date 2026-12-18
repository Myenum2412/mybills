"use client";

import * as React from "react";
import Link from "next/link";
import {
  Building2,
  Check,
  Clock,
  Globe,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Settings,
  Users,
  X,
} from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { initials, roleLabel } from "@/lib/format";

type DayKey =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

interface DayHours {
  open: boolean;
  from: string;
  to: string;
}

interface ExtraContact {
  id: string;
  label: string;
  value: string;
}

interface BusinessProfileData {
  businessName: string;
  primaryCategory: string;
  secondaryCategory: string;
  description: string;
  openingDate: string;
  phone: string;
  email: string;
  website: string;
  bookingUrl: string;
  extraContacts: ExtraContact[];
  streetAddress: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  serviceArea: string;
  taxId: string;
  hours: Record<DayKey, DayHours>;
}

const DAYS: { key: DayKey; label: string }[] = [
  { key: "monday", label: "Monday" },
  { key: "tuesday", label: "Tuesday" },
  { key: "wednesday", label: "Wednesday" },
  { key: "thursday", label: "Thursday" },
  { key: "friday", label: "Friday" },
  { key: "saturday", label: "Saturday" },
  { key: "sunday", label: "Sunday" },
];

const BUSINESS_CATEGORIES = [
  "Retail Store",
  "Wholesale Supplier",
  "Professional Services",
  "Consulting",
  "Technology & Software",
  "Restaurant & Cafe",
  "Healthcare & Clinic",
  "Construction & Contracting",
  "Real Estate",
  "Manufacturing",
  "Education & Training",
  "Logistics & Transport",
  "Hospitality",
  "Other",
];

function storageKey(orgId: number): string {
  return `mybills.business_profile.${orgId}`;
}

function defaultHours(): Record<DayKey, DayHours> {
  return {
    monday: { open: true, from: "09:00", to: "18:00" },
    tuesday: { open: true, from: "09:00", to: "18:00" },
    wednesday: { open: true, from: "09:00", to: "18:00" },
    thursday: { open: true, from: "09:00", to: "18:00" },
    friday: { open: true, from: "09:00", to: "18:00" },
    saturday: { open: true, from: "10:00", to: "14:00" },
    sunday: { open: false, from: "09:00", to: "17:00" },
  };
}

function createDefaultProfile(
  orgName: string,
  userEmail: string,
): BusinessProfileData {
  return {
    businessName: orgName,
    primaryCategory: "Professional Services",
    secondaryCategory: "",
    description: "",
    openingDate: "",
    phone: "",
    email: userEmail,
    website: "",
    bookingUrl: "",
    extraContacts: [],
    streetAddress: "",
    city: "",
    state: "",
    postalCode: "",
    country: "",
    serviceArea: "",
    taxId: "",
    hours: defaultHours(),
  };
}

function loadProfile(
  orgId: number,
  orgName: string,
  userEmail: string,
): BusinessProfileData {
  const fallback = createDefaultProfile(orgName, userEmail);
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey(orgId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<BusinessProfileData>;
    return {
      ...fallback,
      ...parsed,
      extraContacts: Array.isArray(parsed.extraContacts)
        ? parsed.extraContacts
        : fallback.extraContacts,
      hours: {
        ...fallback.hours,
        ...(parsed.hours ?? {}),
      },
    };
  } catch {
    return fallback;
  }
}

function formatLocation(data: BusinessProfileData): string {
  const parts = [data.city, data.state, data.country].filter((part) =>
    part.trim(),
  );
  return parts.length > 0 ? parts.join(", ") : "Location not set";
}

function formatDisplayUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "Website not set";
  return trimmed.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

function ProfileInner({
  orgId,
  orgName,
  orgRole,
  memberCount,
  userName,
  userEmail,
  organizations,
}: {
  orgId: number;
  orgName: string;
  orgRole: "owner" | "admin" | "member";
  memberCount: number;
  userName: string;
  userEmail: string;
  organizations: {
    id: number;
    name: string;
    role: "owner" | "admin" | "member";
    memberCount: number;
  }[];
}) {
  const { notify } = useApp();
  const [form, setForm] = React.useState<BusinessProfileData>(() =>
    loadProfile(orgId, orgName, userEmail),
  );
  const [activeTab, setActiveTab] = React.useState("business");
  const [isEditing, setIsEditing] = React.useState(false);
  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "saved">(
    "idle",
  );
  const nameInputRef = React.useRef<HTMLInputElement>(null);
  const didMountRef = React.useRef(false);

  const cleanProfile = React.useCallback(
    (data: BusinessProfileData): BusinessProfileData => ({
      ...data,
      businessName: data.businessName.trim() || orgName,
      email: data.email.trim(),
      phone: data.phone.trim(),
      website: data.website.trim(),
      bookingUrl: data.bookingUrl.trim(),
      streetAddress: data.streetAddress.trim(),
      city: data.city.trim(),
      state: data.state.trim(),
      postalCode: data.postalCode.trim(),
      country: data.country.trim(),
      serviceArea: data.serviceArea.trim(),
      taxId: data.taxId.trim(),
      secondaryCategory: data.secondaryCategory.trim(),
      description: data.description.trim(),
      extraContacts: data.extraContacts
        .map((item) => ({
          ...item,
          label: item.label.trim(),
          value: item.value.trim(),
        }))
        .filter((item) => item.label || item.value),
    }),
    [orgName],
  );

  const persistProfile = React.useCallback(
    (data: BusinessProfileData): boolean => {
      try {
        window.localStorage.setItem(
          storageKey(orgId),
          JSON.stringify(cleanProfile(data)),
        );
        return true;
      } catch {
        notify("Couldn't auto-save profile details in this browser", "error");
        return false;
      }
    },
    [cleanProfile, notify, orgId],
  );

  React.useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (!isEditing) return;

    const timer = window.setTimeout(() => {
      if (persistProfile(form)) {
        setSaveState("saved");
      }
    }, 400);

    return () => window.clearTimeout(timer);
  }, [form, isEditing, persistProfile]);

  function toggleEditing() {
    if (isEditing) {
      const cleaned = cleanProfile(form);
      if (persistProfile(cleaned)) {
        setSaveState("saved");
      }
      setForm(cleaned);
      setIsEditing(false);
      return;
    }

    setActiveTab("business");
    setIsEditing(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        nameInputRef.current?.focus();
      });
    });
  }

  function updateField<K extends keyof BusinessProfileData>(
    key: K,
    value: BusinessProfileData[K],
  ) {
    if (!isEditing) return;
    setSaveState("saving");
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function updateHours(day: DayKey, patch: Partial<DayHours>) {
    if (!isEditing) return;
    setSaveState("saving");
    setForm((prev) => ({
      ...prev,
      hours: {
        ...prev.hours,
        [day]: { ...prev.hours[day], ...patch },
      },
    }));
  }

  function addExtraContact() {
    if (!isEditing) return;
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `extra-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setSaveState("saving");
    setForm((prev) => ({
      ...prev,
      extraContacts: [...prev.extraContacts, { id, label: "", value: "" }],
    }));
  }

  function updateExtraContact(
    id: string,
    patch: Partial<Pick<ExtraContact, "label" | "value">>,
  ) {
    if (!isEditing) return;
    setSaveState("saving");
    setForm((prev) => ({
      ...prev,
      extraContacts: prev.extraContacts.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    }));
  }

  function removeExtraContact(id: string) {
    if (!isEditing) return;
    setSaveState("saving");
    setForm((prev) => ({
      ...prev,
      extraContacts: prev.extraContacts.filter((item) => item.id !== id),
    }));
  }

  const displayName = form.businessName.trim() || orgName;
  const openDaysCount = DAYS.filter((day) => form.hours[day.key].open).length;

  const stats = [
    { label: "Members", value: String(memberCount) },
    { label: "Organizations", value: String(organizations.length) },
    { label: "Open days", value: `${openDaysCount}/7` },
  ];

  return (
    <section className="flex min-h-full w-full flex-1 flex-col bg-background text-foreground">
      <div className="flex w-full flex-1 flex-col">
        <div
          className="relative h-36 w-full shrink-0 bg-linear-to-br from-[#0d2a20]/90 via-[#167a55]/45 to-[#b45309]/25 sm:h-44"
          aria-hidden="true"
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(640px 260px at 88% 10%, rgba(243, 226, 179, 0.28), transparent 65%), radial-gradient(520px 280px at 12% 100%, rgba(13, 42, 32, 0.5), transparent 65%)",
            }}
          />
        </div>

        <div className="flex w-full flex-1 flex-col px-5 pb-10 sm:px-8 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Avatar className="-mt-12 size-24 shrink-0 border-4 border-background shadow-sm sm:-mt-14 sm:size-28">
              <AvatarFallback className="bg-[#0f5c40] text-2xl font-semibold text-[#f3e2b3]">
                {initials(displayName)}
              </AvatarFallback>
            </Avatar>

            <div className="flex flex-wrap items-center gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                asChild
              >
                <Link href="/settings">
                  <Settings className="size-3.5" />
                  Settings
                </Link>
              </Button>
              <Button
                type="button"
                variant={isEditing ? "default" : "outline"}
                size="sm"
                onClick={toggleEditing}
                aria-pressed={isEditing}
                aria-label={isEditing ? "Finish editing profile" : "Edit profile"}
              >
                {isEditing ? (
                  <>
                    <Check className="size-3.5" />
                    Done
                  </>
                ) : (
                  <>
                    <Pencil className="size-3.5" />
                    Edit
                  </>
                )}
              </Button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <h1
              className="text-3xl font-normal tracking-tight text-foreground sm:text-4xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {displayName}
            </h1>
            <Badge variant="secondary">{roleLabel(orgRole)}</Badge>
            {isEditing && saveState !== "saving" && (
              <Badge variant="outline">Editing</Badge>
            )}
            {saveState === "saving" && (
              <Badge variant="outline" className="border-amber-600/40 text-amber-800">
                Saving…
              </Badge>
            )}
            {saveState === "saved" && (
              <Badge variant="outline" className="border-[#0f5c40]/30 text-[var(--green-700)]">
                Auto-saved
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {form.primaryCategory || "Business"} · Managed by {userName} (
            {userEmail})
          </p>

          <p className="mt-3 max-w-3xl text-sm/relaxed text-foreground/80">
            {form.description.trim() ||
              "Add your business description, contact information, address, and opening hours below so customers and teammates have up-to-date details."}
          </p>

          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {stats.map((stat) => (
              <span key={stat.label} className="flex items-baseline gap-1.5">
                <span className="font-semibold tabular-nums">{stat.value}</span>
                <span className="text-muted-foreground">{stat.label}</span>
              </span>
            ))}
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              {formatLocation(form)}
            </span>
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Globe className="size-3.5 shrink-0" aria-hidden="true" />
              {formatDisplayUrl(form.website)}
            </span>
          </div>

          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="mt-6 flex flex-1 flex-col gap-5"
          >
            <TabsList className="w-full justify-start sm:w-fit">
              <TabsTrigger value="business" className="px-4">
                Business details
              </TabsTrigger>
              <TabsTrigger value="organizations" className="px-4">
                Organizations
              </TabsTrigger>
            </TabsList>

            <TabsContent value="business" className="w-full flex-1">
              <form
                id="business-profile-form"
                onSubmit={(event) => event.preventDefault()}
                className="w-full"
              >
                <fieldset
                  disabled={!isEditing}
                  className="grid min-w-0 w-full gap-5 border-0 p-0 xl:grid-cols-12"
                >
                <div className="flex flex-col gap-5 xl:col-span-7">
                  <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
                    <div className="mb-4 flex items-center gap-2.5">
                      <span className="flex size-8 items-center justify-center rounded-lg bg-[var(--green-100)] text-[var(--green-700)]">
                        <Building2 className="size-4" />
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold text-foreground">
                          Business identity
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Core information shown on invoices, quotes, and public
                          listings
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="grid gap-1.5 sm:col-span-2">
                        <Label htmlFor="bp-name">Business name</Label>
                        <Input
                          ref={nameInputRef}
                          id="bp-name"
                          value={form.businessName}
                          onChange={(e) =>
                            updateField("businessName", e.target.value)
                          }
                          placeholder="Enter your registered business name"
                          maxLength={120}
                          className="h-10 bg-background"
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="bp-primary-category">
                          Primary category
                        </Label>
                        <select
                          id="bp-primary-category"
                          value={form.primaryCategory}
                          onChange={(e) =>
                            updateField("primaryCategory", e.target.value)
                          }
                          className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          {BUSINESS_CATEGORIES.map((category) => (
                            <option key={category} value={category}>
                              {category}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="bp-secondary-category">
                          Additional category{" "}
                          <span className="font-normal text-muted-foreground">
                            (optional)
                          </span>
                        </Label>
                        <Input
                          id="bp-secondary-category"
                          value={form.secondaryCategory}
                          onChange={(e) =>
                            updateField("secondaryCategory", e.target.value)
                          }
                          placeholder="e.g. Repair service, Distributor"
                          maxLength={80}
                          className="h-10 bg-background"
                        />
                      </div>

                      <div className="grid gap-1.5 sm:col-span-2">
                        <div className="flex items-center justify-between gap-2">
                          <Label htmlFor="bp-description">Description</Label>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {form.description.length}/750
                          </span>
                        </div>
                        <textarea
                          id="bp-description"
                          rows={4}
                          maxLength={750}
                          value={form.description}
                          onChange={(e) =>
                            updateField("description", e.target.value)
                          }
                          placeholder="Describe your business, products, services, and what makes you stand out…"
                          className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="bp-opening-date">Opening date</Label>
                        <Input
                          id="bp-opening-date"
                          type="date"
                          value={form.openingDate}
                          onChange={(e) =>
                            updateField("openingDate", e.target.value)
                          }
                          className="h-10 bg-background"
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="bp-tax-id">
                          Tax / Registration ID{" "}
                          <span className="font-normal text-muted-foreground">
                            (optional)
                          </span>
                        </Label>
                        <Input
                          id="bp-tax-id"
                          value={form.taxId}
                          onChange={(e) => updateField("taxId", e.target.value)}
                          placeholder="e.g. GST / VAT / EIN number"
                          maxLength={60}
                          className="h-10 bg-background"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
                    <div className="mb-4 flex items-center gap-2.5">
                      <span className="flex size-8 items-center justify-center rounded-lg bg-[var(--amber-100)] text-[var(--amber-700)]">
                        <MapPin className="size-4" />
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold text-foreground">
                          Location &amp; service area
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Physical storefront address or regions you serve
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="grid gap-1.5 sm:col-span-2">
                        <Label htmlFor="bp-street">Street address</Label>
                        <Input
                          id="bp-street"
                          value={form.streetAddress}
                          onChange={(e) =>
                            updateField("streetAddress", e.target.value)
                          }
                          placeholder="Building number, street, suite"
                          maxLength={180}
                          className="h-10 bg-background"
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="bp-city">City</Label>
                        <Input
                          id="bp-city"
                          value={form.city}
                          onChange={(e) => updateField("city", e.target.value)}
                          placeholder="City"
                          maxLength={80}
                          className="h-10 bg-background"
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="bp-state">State / Province</Label>
                        <Input
                          id="bp-state"
                          value={form.state}
                          onChange={(e) => updateField("state", e.target.value)}
                          placeholder="State or region"
                          maxLength={80}
                          className="h-10 bg-background"
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="bp-postal">Postal / ZIP code</Label>
                        <Input
                          id="bp-postal"
                          value={form.postalCode}
                          onChange={(e) =>
                            updateField("postalCode", e.target.value)
                          }
                          placeholder="Postal code"
                          maxLength={24}
                          className="h-10 bg-background"
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="bp-country">Country</Label>
                        <Input
                          id="bp-country"
                          value={form.country}
                          onChange={(e) =>
                            updateField("country", e.target.value)
                          }
                          placeholder="Country"
                          maxLength={80}
                          className="h-10 bg-background"
                        />
                      </div>

                      <div className="grid gap-1.5 sm:col-span-2">
                        <Label htmlFor="bp-service-area">
                          Service area{" "}
                          <span className="font-normal text-muted-foreground">
                            (optional)
                          </span>
                        </Label>
                        <Input
                          id="bp-service-area"
                          value={form.serviceArea}
                          onChange={(e) =>
                            updateField("serviceArea", e.target.value)
                          }
                          placeholder="e.g. Metro area, North District, Nationwide"
                          maxLength={160}
                          className="h-10 bg-background"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-5 xl:col-span-5">
                  <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
                    <div className="mb-4 flex items-center gap-2.5">
                      <span className="flex size-8 items-center justify-center rounded-lg bg-secondary text-foreground">
                        <Phone className="size-4" />
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold text-foreground">
                          Contact &amp; links
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          How customers can reach or book with you
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-4">
                      <div className="grid gap-1.5">
                        <Label htmlFor="bp-phone">Phone number</Label>
                        <Input
                          id="bp-phone"
                          type="tel"
                          value={form.phone}
                          onChange={(e) => updateField("phone", e.target.value)}
                          placeholder="+1 (555) 123-4567"
                          maxLength={40}
                          className="h-10 bg-background"
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="bp-email">Business email</Label>
                        <Input
                          id="bp-email"
                          type="email"
                          value={form.email}
                          onChange={(e) => updateField("email", e.target.value)}
                          placeholder="hello@yourbusiness.com"
                          maxLength={180}
                          className="h-10 bg-background"
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="bp-website">Website</Label>
                        <Input
                          id="bp-website"
                          type="url"
                          value={form.website}
                          onChange={(e) =>
                            updateField("website", e.target.value)
                          }
                          placeholder="https://yourbusiness.com"
                          maxLength={240}
                          className="h-10 bg-background"
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="bp-booking">
                          Appointment / booking link{" "}
                          <span className="font-normal text-muted-foreground">
                            (optional)
                          </span>
                        </Label>
                        <Input
                          id="bp-booking"
                          type="url"
                          value={form.bookingUrl}
                          onChange={(e) =>
                            updateField("bookingUrl", e.target.value)
                          }
                          placeholder="https://yourbusiness.com/book"
                          maxLength={240}
                          className="h-10 bg-background"
                        />
                      </div>

                      {form.extraContacts.map((item, index) => (
                        <div
                          key={item.id}
                          className="grid gap-2 border-t border-border pt-3 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)_auto] sm:items-end"
                        >
                          <div className="grid gap-1.5">
                            <Label htmlFor={`bp-extra-label-${item.id}`}>
                              Label {index + 1}
                            </Label>
                            <Input
                              id={`bp-extra-label-${item.id}`}
                              value={item.label}
                              onChange={(e) =>
                                updateExtraContact(item.id, {
                                  label: e.target.value,
                                })
                              }
                              placeholder="e.g. WhatsApp, Fax"
                              maxLength={60}
                              className="h-10 bg-background"
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor={`bp-extra-value-${item.id}`}>
                              Details
                            </Label>
                            <Input
                              id={`bp-extra-value-${item.id}`}
                              value={item.value}
                              onChange={(e) =>
                                updateExtraContact(item.id, {
                                  value: e.target.value,
                                })
                              }
                              placeholder="Number, email, or URL"
                              maxLength={240}
                              className="h-10 bg-background"
                            />
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeExtraContact(item.id)}
                            aria-label={`Remove contact field ${index + 1}`}
                            className="h-10 w-10 text-muted-foreground hover:text-destructive"
                          >
                            <X className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      ))}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={addExtraContact}
                        className="w-fit"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                        Add more
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
                    <div className="mb-4 flex items-center gap-2.5">
                      <span className="flex size-8 items-center justify-center rounded-lg bg-secondary text-foreground">
                        <Clock className="size-4" />
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold text-foreground">
                          Opening hours
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Regular weekly business schedule
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col divide-y divide-border">
                      {DAYS.map(({ key, label }) => {
                        const slot = form.hours[key];
                        return (
                          <div
                            key={key}
                            className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                          >
                            <label className="flex min-w-24 cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                              <input
                                type="checkbox"
                                checked={slot.open}
                                onChange={(e) =>
                                  updateHours(key, { open: e.target.checked })
                                }
                                className="size-4 rounded border-input accent-[#0f5c40]"
                              />
                              {label}
                            </label>
                            {slot.open ? (
                              <div className="flex items-center gap-1.5">
                                <Input
                                  type="time"
                                  aria-label={`${label} opening time`}
                                  value={slot.from}
                                  onChange={(e) =>
                                    updateHours(key, { from: e.target.value })
                                  }
                                  className="h-8 w-[132px] bg-background px-2 text-xs tabular-nums"
                                />
                                <span className="text-xs text-muted-foreground">
                                  to
                                </span>
                                <Input
                                  type="time"
                                  aria-label={`${label} closing time`}
                                  value={slot.to}
                                  onChange={(e) =>
                                    updateHours(key, { to: e.target.value })
                                  }
                                  className="h-8 w-[132px] bg-background px-2 text-xs tabular-nums"
                                />
                              </div>
                            ) : (
                              <span className="text-xs font-medium text-muted-foreground">
                                Closed
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
                </fieldset>
              </form>
            </TabsContent>

            <TabsContent value="organizations" className="w-full flex-1">
              <div className="rounded-xl border border-border bg-card p-6">
                <div className="mb-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-8 items-center justify-center rounded-lg bg-secondary text-foreground">
                      <Users className="size-4" />
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Organizations
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Workspaces you currently belong to
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/users">Manage users</Link>
                  </Button>
                </div>

                <ul className="divide-y divide-border">
                  {organizations.map((org) => (
                    <li
                      key={org.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-[var(--surface-2)] text-xs font-semibold text-foreground"
                          aria-hidden="true"
                        >
                          {initials(org.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 truncate text-sm font-medium text-foreground">
                            {org.name}
                            {org.id === orgId && (
                              <span className="self-pill">Active</span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {org.memberCount}{" "}
                            {org.memberCount === 1 ? "member" : "members"}
                          </p>
                        </div>
                      </div>
                      <Badge variant="secondary">{roleLabel(org.role)}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </section>
  );
}

export default function ProfileBlock() {
  const { auth } = useAuth();
  if (!auth) return null;

  const { user, organizations, activeOrgId } = auth;
  const activeOrg =
    organizations.find((org) => org.id === activeOrgId) ?? organizations[0];
  if (!activeOrg) return null;

  return (
    <ProfileInner
      key={activeOrg.id}
      orgId={activeOrg.id}
      orgName={activeOrg.name}
      orgRole={activeOrg.role}
      memberCount={activeOrg.memberCount}
      userName={user.name}
      userEmail={user.email}
      organizations={organizations}
    />
  );
}
