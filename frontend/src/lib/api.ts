import type {
  AuthConfig,
  AuthPayload,
  Bill,
  BillInput,
  BillsResponse,
  CreateRoleInput,
  CreateUserInput,
  HealthResponse,
  LoginResponse,
  OrgMember,
  OtpRequestResponse,
  PasswordResetRequestResponse,
  RegisterInput,
  RolesResponse,
  Summary,
  UpdateUserInput,
  UsersResponse,
  VerificationRequiredResponse,
} from "./types";

export class ApiError extends Error {
  status: number;
  field?: string;

  constructor(message: string, status: number, field?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.field = field;
  }
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

const SILENT_AUTH_PATHS = [
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/refresh",
  "/api/auth/logout",
  "/api/auth/me",
  "/api/auth/config",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/verify-email",
  "/api/auth/resend-verification",
  "/api/auth/otp/",
  "/api/auth/2fa/verify",
  "/api/auth/google",
];

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefreshToken(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = fetch("/api/auth/refresh", {
    method: "POST",
    cache: "no-store",
    credentials: "same-origin",
  })
    .then((res) => res.ok)
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

async function request<T>(
  path: string,
  init?: RequestInit,
  allowRefresh = true,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      cache: "no-store",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      "Can't reach the API. Make sure the Rust backend is running.",
      0,
    );
  }

  const isSilentAuth = SILENT_AUTH_PATHS.some((prefix) =>
    path.startsWith(prefix),
  );

  // Attempt one transparent refresh-token rotation before ending the session.
  if (response.status === 401 && allowRefresh && !isSilentAuth) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      return request<T>(path, init, false);
    }
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let field: string | undefined;
    try {
      const body = (await response.json()) as {
        error?: string;
        field?: string;
      };
      if (body.error) message = body.error;
      field = body.field;
    } catch {
      // Response was not JSON; keep the generic message.
    }
    if (
      response.status === 401 &&
      typeof window !== "undefined" &&
      !isSilentAuth
    ) {
      window.dispatchEvent(new Event("mybills:unauthorized"));
    }
    throw new ApiError(message, response.status, field);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export interface ListBillsParams {
  status?: string;
  category?: string;
  q?: string;
  month?: string;
  sort?: string;
  order?: "asc" | "desc";
}

export const api = {
  health(): Promise<HealthResponse> {
    return request<HealthResponse>("/api/health");
  },

  auth: {
    config(): Promise<AuthConfig> {
      return request<AuthConfig>("/api/auth/config");
    },

    register(input: RegisterInput): Promise<VerificationRequiredResponse> {
      return request<VerificationRequiredResponse>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },

    login(
      email: string,
      password: string,
      rememberMe = true,
    ): Promise<LoginResponse> {
      return request<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, rememberMe }),
      });
    },

    refresh(): Promise<AuthPayload> {
      return request<AuthPayload>("/api/auth/refresh", {
        method: "POST",
      });
    },

    logout(): Promise<void> {
      return request<void>("/api/auth/logout", { method: "POST" });
    },

    me(): Promise<AuthPayload> {
      return request<AuthPayload>("/api/auth/me");
    },

    forgotPassword(email: string): Promise<PasswordResetRequestResponse> {
      return request<PasswordResetRequestResponse>("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
    },

    resetPassword(input: {
      token?: string;
      email?: string;
      code?: string;
      newPassword: string;
      confirmPassword: string;
    }): Promise<{ ok: boolean; message: string }> {
      return request<{ ok: boolean; message: string }>("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },

    verifyEmail(input: {
      token?: string;
      email?: string;
      code?: string;
    }): Promise<AuthPayload> {
      return request<AuthPayload>("/api/auth/verify-email", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },

    resendVerification(email: string): Promise<PasswordResetRequestResponse> {
      return request<PasswordResetRequestResponse>(
        "/api/auth/resend-verification",
        {
          method: "POST",
          body: JSON.stringify({ email }),
        },
      );
    },

    requestOtp(identifier: string): Promise<OtpRequestResponse> {
      return request<OtpRequestResponse>("/api/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ identifier }),
      });
    },

    verifyOtp(input: {
      challengeId: number;
      code: string;
      rememberMe?: boolean;
    }): Promise<AuthPayload> {
      return request<AuthPayload>("/api/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },

    verifyTwoFactor(input: {
      challengeId: number;
      code: string;
      rememberMe?: boolean;
    }): Promise<AuthPayload> {
      return request<AuthPayload>("/api/auth/2fa/verify", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },

    toggleTwoFactor(enabled: boolean): Promise<AuthPayload> {
      return request<AuthPayload>("/api/auth/2fa/toggle", {
        method: "POST",
        body: JSON.stringify({ enabled }),
      });
    },

    googleSignIn(credential: string, rememberMe = true): Promise<AuthPayload> {
      return request<AuthPayload>("/api/auth/google", {
        method: "POST",
        body: JSON.stringify({ credential, rememberMe }),
      });
    },

    switchOrg(orgId: number): Promise<AuthPayload> {
      return request<AuthPayload>("/api/auth/switch-org", {
        method: "POST",
        body: JSON.stringify({ orgId }),
      });
    },
  },

  orgs: {
    create(name: string): Promise<AuthPayload> {
      return request<AuthPayload>("/api/orgs", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
    },
  },

  roles: {
    list(): Promise<RolesResponse> {
      return request<RolesResponse>("/api/roles");
    },

    create(input: CreateRoleInput): Promise<RolesResponse> {
      return request<RolesResponse>("/api/roles", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },
  },

  users: {
    list(): Promise<UsersResponse> {
      return request<UsersResponse>("/api/users");
    },

    create(input: CreateUserInput): Promise<OrgMember> {
      return request<OrgMember>("/api/users", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },

    update(id: number, input: UpdateUserInput): Promise<OrgMember> {
      return request<OrgMember>(`/api/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      });
    },

    remove(id: number): Promise<void> {
      return request<void>(`/api/users/${id}`, { method: "DELETE" });
    },
  },

  summary(month?: string): Promise<Summary> {
    const query = month ? `?month=${encodeURIComponent(month)}` : "";
    return request<Summary>(`/api/summary${query}`);
  },

  listBills(params: ListBillsParams = {}): Promise<BillsResponse> {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "" && value !== "all") {
        search.set(key, String(value));
      }
    }
    const qs = search.toString();
    return request<BillsResponse>(`/api/bills${qs ? `?${qs}` : ""}`);
  },

  getBill(id: number): Promise<Bill> {
    return request<Bill>(`/api/bills/${id}`);
  },

  createBill(input: BillInput): Promise<Bill> {
    return request<Bill>("/api/bills", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  updateBill(
    id: number,
    input: Partial<BillInput> & { paid?: boolean },
  ): Promise<Bill> {
    return request<Bill>(`/api/bills/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  deleteBill(id: number): Promise<void> {
    return request<void>(`/api/bills/${id}`, { method: "DELETE" });
  },
};
