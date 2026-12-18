import type {
  AuthPayload,
  Bill,
  BillInput,
  BillsResponse,
  CreateUserInput,
  HealthResponse,
  OrgMember,
  Summary,
  UpdateUserInput,
  UsersResponse,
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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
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
    // A protected request was rejected: let AuthProvider drop the session and
    // send the person back to the login page. Login and session-restore calls
    // handle their own 401s instead.
    const silentAuthPaths = [
      "/api/auth/login",
      "/api/auth/logout",
      "/api/auth/me",
    ];
    if (
      response.status === 401 &&
      typeof window !== "undefined" &&
      !silentAuthPaths.some((prefix) => path.startsWith(prefix))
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
    login(email: string, password: string): Promise<AuthPayload> {
      return request<AuthPayload>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
    },

    logout(): Promise<void> {
      return request<void>("/api/auth/logout", { method: "POST" });
    },

    me(): Promise<AuthPayload> {
      return request<AuthPayload>("/api/auth/me");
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
