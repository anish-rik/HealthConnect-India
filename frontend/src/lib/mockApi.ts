/**
 * mockApi.ts
 * Client-side demo/offline fallback.
 *
 * All demo patient seed data has been removed. The mock layer now only handles:
 *   - OTP send/verify (returns devOtp so the flow can be tested without SMS)
 *   - Authenticated endpoints for the currently logged-in user using data they
 *     create themselves (records, appointments, share tokens stored in localStorage)
 *
 * If the real backend is reachable this file is never called.
 */

// ── Helpers ──────────────────────────────────────────────────────────────────

function getActiveUserId(currentToken?: string | null): string {
  if (currentToken && currentToken.startsWith("mock-token-")) {
    return currentToken.replace("mock-token-", "");
  }
  return localStorage.getItem("mock_user_id") || "unknown";
}

function getActiveUser(userId: string) {
  try {
    const stored = localStorage.getItem(`mock_profile_${userId}`);
    if (stored) return JSON.parse(stored);
  } catch (_) {}
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────

export async function handleMockRequest(
  endpoint: string,
  options: any = {},
  currentToken?: string | null,
) {
  const method = (options.method || "GET").toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};

  console.log(`[Mock Fallback] ${method} ${endpoint}`);

  // ── AUTH: Login (phone + password) or ABHA login ──────────────────────────
  if (endpoint.startsWith("/auth/login")) {
    // Without backend there is no way to validate credentials.
    throw new Error("Backend is unavailable. Please check your connection and try again.");
  }

  // ── AUTH: Send OTP ────────────────────────────────────────────────────────
  if (endpoint === "/auth/send-otp") {
    const identifier = (body.identifier || "").replace(/\D/g, "");
    if (!identifier) throw new Error("Phone number or ABHA ID is required");

    // In offline mode we cannot look up the user's phone, so we echo back
    // a fixed dev OTP and use whatever was entered as the phone key.
    const phoneKey = identifier.slice(-10);
    const mockOtp = "123456";
    localStorage.setItem(`mock_otp_${phoneKey}`, mockOtp);

    return {
      success: true,
      message: "If this number is registered, an OTP has been sent",
      data: {
        expiresIn: 600,
        phone: phoneKey,
        maskedPhone: `XXXXXX${phoneKey.slice(-4)}`,
        devOtp: mockOtp, // ⚠️ only shown when backend is unreachable
      },
    };
  }

  // ── AUTH: Verify OTP ──────────────────────────────────────────────────────
  if (endpoint === "/auth/verify-otp") {
    const phone = (body.phone || "").replace(/\D/g, "").slice(-10);
    const storedOtp = localStorage.getItem(`mock_otp_${phone}`);

    if (!storedOtp || body.otp !== storedOtp) {
      throw new Error("Incorrect OTP. Please try again.");
    }

    localStorage.removeItem(`mock_otp_${phone}`);

    // Create a minimal stub user for this session
    const userId = `offline-${phone}`;
    const stubUser = {
      id: userId,
      name: "You",
      email: "",
      phone,
      role: "user" as const,
    };

    localStorage.setItem(`mock_profile_${userId}`, JSON.stringify(stubUser));
    localStorage.setItem("mock_user_id", userId);

    const token = `mock-token-${userId}`;
    localStorage.setItem("authToken", token);

    return {
      success: true,
      message: "Signed in (offline mode)",
      data: { token, user: stubUser },
    };
  }

  // ── For all remaining endpoints resolve the active user ───────────────────
  const activeUserId = getActiveUserId(currentToken);
  const activeUser = getActiveUser(activeUserId);

  // ── AUTH: Profile ─────────────────────────────────────────────────────────
  if (endpoint === "/auth/profile") {
    if (!activeUser) throw new Error("Not authenticated");
    return { success: true, data: activeUser };
  }

  // ── AUTH: Update Profile ──────────────────────────────────────────────────
  if (endpoint === "/auth/profile" && method === "PUT") {
    const updated = { ...(activeUser || {}), ...body };
    localStorage.setItem(`mock_profile_${activeUserId}`, JSON.stringify(updated));
    return { success: true, data: updated };
  }

  // ── RECORDS: List ─────────────────────────────────────────────────────────
  if (endpoint === "/records" && method === "GET") {
    const records = JSON.parse(localStorage.getItem(`custom_records_${activeUserId}`) || "[]");
    return { success: true, data: records };
  }

  // ── RECORDS: Create ───────────────────────────────────────────────────────
  if (endpoint === "/records" && method === "POST") {
    const newRecord = {
      _id: `rec-${Date.now()}`,
      recordType: body.recordType || "visit_summary",
      title: body.title || "Medical Record",
      description: body.description || "",
      date: body.date || new Date().toISOString(),
      doctor: body.doctor || { name: "Unknown", hospital: "Unknown" },
    };
    const existing = JSON.parse(localStorage.getItem(`custom_records_${activeUserId}`) || "[]");
    localStorage.setItem(
      `custom_records_${activeUserId}`,
      JSON.stringify([newRecord, ...existing]),
    );
    return { success: true, message: "Record created (offline)", data: newRecord };
  }

  // ── RECORDS: Delete ───────────────────────────────────────────────────────
  if (endpoint.startsWith("/records/") && method === "DELETE") {
    const id = endpoint.replace("/records/", "");
    const existing = JSON.parse(localStorage.getItem(`custom_records_${activeUserId}`) || "[]");
    const filtered = existing.filter((r: any) => r._id !== id);
    localStorage.setItem(`custom_records_${activeUserId}`, JSON.stringify(filtered));
    return { success: true, message: "Record deleted (offline)" };
  }

  // ── APPOINTMENTS: List ────────────────────────────────────────────────────
  if (endpoint === "/appointments" && method === "GET") {
    const apts = JSON.parse(localStorage.getItem(`custom_apts_${activeUserId}`) || "[]");
    return { success: true, data: apts };
  }

  // ── APPOINTMENTS: Create ──────────────────────────────────────────────────
  if (endpoint === "/appointments" && method === "POST") {
    const newApt = {
      _id: `apt-${Date.now()}`,
      appointmentDate: body.appointmentDate || new Date().toISOString(),
      doctor: body.doctor || "Doctor",
      reason: body.reason || "Consultation",
      consultationType: body.consultationType || "in-person",
      status: "scheduled",
    };
    const existing = JSON.parse(localStorage.getItem(`custom_apts_${activeUserId}`) || "[]");
    localStorage.setItem(`custom_apts_${activeUserId}`, JSON.stringify([newApt, ...existing]));
    return { success: true, message: "Appointment booked (offline)", data: newApt };
  }

  // ── ABHA: Status ──────────────────────────────────────────────────────────
  if (endpoint === "/abha/status") {
    return {
      success: true,
      data: { isLinked: false, abhaId: null, user: activeUser },
    };
  }

  // ── SHARE: Generate ───────────────────────────────────────────────────────
  if (endpoint === "/share/generate") {
    const shareToken = `share-${Math.random().toString(36).substring(2, 10)}`;
    const expiresAt = new Date(Date.now() + (body.expiryHours || 24) * 3600000).toISOString();
    const shareUrl = `${window.location.origin}/share/${shareToken}`;
    const shareInfo = {
      token: shareToken,
      shareUrl,
      expiresAt,
      userId: activeUserId,
      recordId: body.recordId || null,
    };
    localStorage.setItem(`share_token_${shareToken}`, JSON.stringify(shareInfo));
    return { success: true, data: shareInfo };
  }

  // ── SHARE: List tokens ────────────────────────────────────────────────────
  if (endpoint === "/share/my-tokens" && method === "GET") {
    const tokens: any[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith("share_token_")) {
        try {
          const parsed = JSON.parse(localStorage.getItem(key) || "{}");
          if (parsed.userId === activeUserId && new Date(parsed.expiresAt) > new Date()) {
            tokens.push({
              id: parsed.token,
              token: parsed.token,
              shareUrl: parsed.shareUrl,
              label: parsed.recordId ? "Specific Record Share" : "Medical History QR",
              expiresAt: parsed.expiresAt,
              accessCount: 0,
              createdAt: new Date().toISOString(),
            });
          }
        } catch (_) {}
      }
    }
    return { success: true, data: tokens };
  }

  // ── SHARE: Revoke ─────────────────────────────────────────────────────────
  if (endpoint.startsWith("/share/") && method === "DELETE") {
    localStorage.removeItem(`share_token_${endpoint.replace("/share/", "")}`);
    return { success: true, message: "Token revoked" };
  }

  // ── SHARE: Public Timeline ────────────────────────────────────────────────
  if (endpoint.startsWith("/share/public/")) {
    const shareToken = endpoint.replace("/share/public/", "");
    const saved = localStorage.getItem(`share_token_${shareToken}`);
    if (!saved) throw new Error("Share link not found or expired");

    const parsed = JSON.parse(saved);
    const ownerProfile = getActiveUser(parsed.userId);
    let records = JSON.parse(localStorage.getItem(`custom_records_${parsed.userId}`) || "[]");
    if (parsed.recordId) records = records.filter((r: any) => r._id === parsed.recordId);

    return {
      success: true,
      data: {
        patient: ownerProfile
          ? {
              name: ownerProfile.name,
              gender: ownerProfile.gender,
              dateOfBirth: ownerProfile.dateOfBirth,
            }
          : { name: "Patient" },
        recordCount: records.length,
        timeline: records,
        expiresAt: parsed.expiresAt,
      },
    };
  }

  // ── Fallback ──────────────────────────────────────────────────────────────
  return { success: true, data: [] };
}
