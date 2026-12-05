/**
 * apiClient.ts
 *
 * Thin HTTP client around fetch(). Errors are thrown so callers can handle them.
 * Mock / demo mode is a separate opt-in (VITE_DEMO_MODE=true) — it is never
 * activated automatically on network errors.
 */

// Fail loudly at build time if VITE_API_URL is missing in production
const API_BASE_URL: string = (() => {
  const url = import.meta.env.VITE_API_URL as string | undefined;
  if (!url && import.meta.env.PROD) {
    throw new Error(
      "VITE_API_URL is required in production builds. Set it in your Vercel environment variables.",
    );
  }
  return url || "http://localhost:5001/api";
})();

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  details?: Array<{ field: string; message: string }>;
}

export interface UserData {
  id: string;
  email: string;
  name: string;
  role: "user" | "doctor" | "admin";
  phone?: string;
  dateOfBirth?: string;
  gender?: string;
  language?: string;
  abhaId?: string;
  isVerified?: boolean;
  address?: string;
}

export interface RecordData {
  _id: string;
  userId: string;
  recordType: string;
  title: string;
  description?: string;
  date: string;
  doctor?: { name?: string; qualification?: string; hospital?: string };
  diagnosis?: string;
  treatmentPlan?: string;
  medicines?: Array<{ name: string; dosage?: string; frequency?: string; duration?: string }>;
  labTests?: Array<{ testName: string; result?: string; normalRange?: string; unit?: string }>;
  attachments?: Array<{ filename: string; originalName?: string; uploadedAt: string }>;
  sharedWith?: Array<{ userId: string; accessLevel: string; grantedAt: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentData {
  _id: string;
  userId: string | UserData;
  doctorId: string | UserData;
  appointmentDate: string;
  timeSlot: { startTime: string; endTime: string };
  reason?: string;
  status: string;
  consultationType: string;
  consultationLink?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

class ApiClient {
  private baseURL: string;
  private token: string | null;

  constructor() {
    this.baseURL = API_BASE_URL;
    // Read from localStorage at construction (module level, once)
    this.token = typeof localStorage !== "undefined" ? localStorage.getItem("authToken") : null;
  }

  setToken(token: string): void {
    this.token = token;
    localStorage.setItem("authToken", token);
  }

  removeToken(): void {
    this.token = null;
    localStorage.removeItem("authToken");
  }

  private async request<T = unknown>(
    endpoint: string,
    options: RequestInit = {},
  ): Promise<ApiResponse<T>> {
    const url = `${this.baseURL}${endpoint}`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    };

    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const response = await fetch(url, { ...options, headers });

    let body: ApiResponse<T>;
    try {
      body = (await response.json()) as ApiResponse<T>;
    } catch {
      body = { success: false, error: `HTTP ${response.status}` };
    }

    if (!response.ok) {
      const message = (body as { error?: string | { message?: string } }).error
        ? typeof (body as { error?: unknown }).error === "string"
          ? (body as { error: string }).error
          : ((body as { error: { message?: string } }).error?.message ?? "Request failed")
        : "Request failed";
      throw new Error(message);
    }

    return body;
  }

  /**
   * Multipart upload — do NOT set Content-Type, the browser sets it with boundary.
   */
  async requestMultipart<T = unknown>(
    endpoint: string,
    formData: FormData,
    method = "POST",
  ): Promise<ApiResponse<T>> {
    const url = `${this.baseURL}${endpoint}`;
    const headers: Record<string, string> = {};

    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const response = await fetch(url, { method, headers, body: formData });

    let body: ApiResponse<T>;
    try {
      body = (await response.json()) as ApiResponse<T>;
    } catch {
      body = { success: false, error: `HTTP ${response.status}` };
    }

    if (!response.ok) {
      throw new Error(
        typeof (body as { error?: unknown }).error === "string"
          ? (body as { error: string }).error
          : "Upload failed",
      );
    }

    return body;
  }

  // ── Auth endpoints ───────────────────────────────────────────────────────────

  auth = {
    register: (data: Record<string, string>) =>
      this.request<{ token: string; user: UserData }>("/auth/register", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    login: (data: { phone: string; password: string }) =>
      this.request<{ token: string; user: UserData }>("/auth/login", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    loginAbha: (data: { abhaId: string; password: string }) =>
      this.request<{ token: string; user: UserData }>("/auth/login-abha", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    sendOtp: (identifier: string) =>
      this.request<{ expiresIn: number; maskedPhone?: string; devOtp?: string }>("/auth/send-otp", {
        method: "POST",
        body: JSON.stringify({ identifier }),
      }),
    verifyOtp: (identifier: string, otp: string) =>
      this.request<{ token: string; user: UserData }>("/auth/verify-otp", {
        method: "POST",
        body: JSON.stringify({ identifier, otp }),
      }),
    getProfile: () => this.request<UserData>("/auth/profile", { method: "GET" }),
    updateProfile: (data: Partial<UserData>) =>
      this.request<UserData>("/auth/profile", {
        method: "PUT",
        body: JSON.stringify(data),
      }),
  };

  // ── Health records endpoints ─────────────────────────────────────────────────

  records = {
    list: () =>
      this.request<{
        records: RecordData[];
        pagination: { page: number; limit: number; total: number; pages: number };
      }>("/records", { method: "GET" }),
    create: (data: Partial<RecordData>, files?: File[]) => {
      if (files && files.length > 0) {
        const formData = new FormData();
        Object.entries(data).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            formData.append(key, typeof value === "object" ? JSON.stringify(value) : String(value));
          }
        });
        files.forEach((file) => formData.append("attachments", file));
        return this.requestMultipart<RecordData>("/records", formData);
      }
      return this.request<RecordData>("/records", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
    get: (id: string) => this.request<RecordData>(`/records/${id}`, { method: "GET" }),
    update: (id: string, data: Partial<RecordData>) =>
      this.request<RecordData>(`/records/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) => this.request(`/records/${id}`, { method: "DELETE" }),
    share: (id: string, userId: string) =>
      this.request(`/records/${id}/share`, {
        method: "POST",
        body: JSON.stringify({ userId }),
      }),
  };

  // ── Appointments endpoints ────────────────────────────────────────────────────

  appointments = {
    list: () => this.request<AppointmentData[]>("/appointments", { method: "GET" }),
    create: (data: Partial<AppointmentData>) =>
      this.request<AppointmentData>("/appointments", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    get: (id: string) => this.request<AppointmentData>(`/appointments/${id}`, { method: "GET" }),
    update: (id: string, data: Partial<AppointmentData>) =>
      this.request<AppointmentData>(`/appointments/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    cancel: (id: string, reason?: string) =>
      this.request<AppointmentData>(`/appointments/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
  };

  // ── ABHA endpoints ───────────────────────────────────────────────────────────

  abha = {
    verify: (abhaNumber: string) =>
      this.request("/abha/verify", {
        method: "POST",
        body: JSON.stringify({ abhaNumber }),
      }),
    link: (abhaNumber: string) =>
      this.request("/abha/link", {
        method: "POST",
        body: JSON.stringify({ abhaNumber }),
      }),
    status: () => this.request("/abha/status", { method: "GET" }),
    createConsentRequest: () => this.request("/abha/consent-request", { method: "POST" }),
    getConsentStatus: () => this.request("/abha/consent-status", { method: "GET" }),
    getHealthRecords: () => this.request("/abha/health-records", { method: "GET" }),
  };

  // ── Share / QR endpoints ─────────────────────────────────────────────────────

  share = {
    generate: (data: { expiryHours?: number; label?: string; recordId?: string } = {}) =>
      this.request<{ token: string; shareUrl: string; expiresAt: string; label: string }>(
        "/share/generate",
        { method: "POST", body: JSON.stringify(data) },
      ),
    listTokens: () => this.request("/share/my-tokens", { method: "GET" }),
    revoke: (tokenId: string) => this.request(`/share/${tokenId}`, { method: "DELETE" }),
    getPublicTimeline: (token: string) => this.request(`/share/public/${token}`, { method: "GET" }),
  };
}

export const apiClient = new ApiClient();
