export type BillStatus = "paid" | "overdue" | "pending";

export interface Bill {
  id: number;
  title: string;
  vendor: string;
  amount: number;
  category: string;
  /** YYYY-MM-DD */
  dueDate: string;
  paidAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  status: BillStatus;
  daysUntilDue: number;
}

export interface BillsResponse {
  bills: Bill[];
  count: number;
  total: number;
}

export interface BillInput {
  title: string;
  vendor: string;
  amount: number;
  category: string;
  dueDate: string;
  notes: string;
  paid?: boolean;
}

export interface CategorySummary {
  category: string;
  total: number;
  paid: number;
  outstanding: number;
  count: number;
}

export interface MonthSummary {
  month: string;
  label: string;
  total: number;
  paid: number;
  unpaid: number;
  count: number;
}

export interface Summary {
  month: string;
  today: string;
  totals: {
    total: number;
    paid: number;
    outstanding: number;
    count: number;
    paidCount: number;
    unpaidCount: number;
  };
  overdue: {
    total: number;
    count: number;
  };
  byCategory: CategorySummary[];
  monthly: MonthSummary[];
  upcoming: Bill[];
}

export interface HealthResponse {
  status: string;
  database: string;
  version: string;
  uptimeSeconds: number;
  time: string;
}

export type OrgRole = string;

export interface RoleDefinition {
  slug: string;
  label: string;
  description: string;
  canManageUsers: boolean;
  canManageRoles: boolean;
}

export interface Permissions {
  canManageUsers: boolean;
  canManageRoles: boolean;
}

export interface AuthConfig {
  googleEnabled: boolean;
  googleClientId: string | null;
  devDelivery: boolean;
  roles: RoleDefinition[];
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
}

export interface Organization {
  id: number;
  name: string;
  role: OrgRole;
  memberCount: number;
}

export interface AuthPayload {
  user: AuthUser;
  organizations: Organization[];
  activeOrgId: number;
  permissions: Permissions;
  roles: RoleDefinition[];
  sessionExpiresAt: string | null;
}

export interface VerificationRequiredResponse {
  requiresVerification: true;
  email: string;
  challengeId: number;
  expiresAt: string;
  message: string;
  devCode?: string;
  devToken?: string;
}

export interface TwoFactorRequiredResponse {
  requiresTwoFactor: true;
  challengeId: number;
  destination: string;
  rememberMe: boolean;
  expiresAt: string;
  message: string;
  devCode?: string;
}

export type LoginResponse =
  | AuthPayload
  | VerificationRequiredResponse
  | TwoFactorRequiredResponse;

export interface PasswordResetRequestResponse {
  ok: boolean;
  email: string;
  message: string;
  devCode?: string;
  devToken?: string;
  challengeId?: number;
  expiresAt?: string;
}

export interface OtpRequestResponse {
  ok: boolean;
  challengeId: number;
  destination: string;
  expiresAt: string;
  message: string;
  devCode?: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  phone?: string;
  password: string;
  confirmPassword: string;
  orgName?: string;
}

export interface OrgMember {
  id: number;
  name: string;
  email: string;
  role: OrgRole;
  joinedAt: string;
  isSelf: boolean;
}

export interface UsersResponse {
  users: OrgMember[];
}

export interface RolesResponse {
  roles: RoleDefinition[];
}

export interface CreateRoleInput {
  slug?: string;
  label: string;
  description?: string;
  canManageUsers?: boolean;
  canManageRoles?: boolean;
}

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: string;
}

export interface UpdateUserInput {
  name?: string;
  role?: string;
  password?: string;
}

export const CATEGORIES = [
  "Housing",
  "Utilities",
  "Subscriptions",
  "Insurance",
  "Food",
  "Transport",
  "Health",
  "Education",
  "Entertainment",
  "Other",
] as const;

export const CATEGORY_COLORS: Record<string, string> = {
  Housing: "#167a55",
  Utilities: "#2f6fa8",
  Subscriptions: "#7c5cbf",
  Insurance: "#b7791f",
  Food: "#d1653f",
  Transport: "#0f8a8a",
  Health: "#c2416b",
  Education: "#4d6b2f",
  Entertainment: "#9a5b2e",
  Other: "#7a7f76",
};
