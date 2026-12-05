import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/components/auth-provider";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import { apiClient, type RecordData, type AppointmentData } from "@/lib/apiClient";
import {
  FileText,
  Calendar,
  User,
  LogOut,
  IdCard,
  QrCode,
  X,
  Download,
  Copy,
  Clock,
  Check,
  AlertCircle,
  Link2,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { AppIcon } from "@/components/logo";
import { QRCodeSVG } from "qrcode.react";

export const Route = createFileRoute("/dashboard")({
  component: DashboardPage,
});

interface HealthRecord {
  _id: string;
  title: string;
  recordType: string;
  date: string;
  doctor?: { name: string; hospital: string };
}

interface Appointment {
  _id: string;
  appointmentDate: string;
  doctor?: string;
  reason: string;
  status: string;
}

interface ABHAStatus {
  isLinked: boolean;
  abhaId?: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

function DashboardPage() {
  const navigate = useNavigate();
  const { user, logout, isLoading: authLoading } = useAuth();
  const [records, setRecords] = useState<RecordData[]>([]);
  const [appointments, setAppointments] = useState<AppointmentData[]>([]);
  const [abhaStatus, setAbhaStatus] = useState<ABHAStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"overview" | "records" | "appointments">("overview");

  // QR Code state
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrRecordId, setQrRecordId] = useState<string | null>(null);
  const [qrData, setQrData] = useState<{
    shareUrl: string;
    expiresAt: string;
    token: string;
  } | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrExpiry, setQrExpiry] = useState(24);
  const [copied, setCopied] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const qrRef = useRef<HTMLDivElement>(null);

  // Active share tokens (Manage Links panel)
  const [activeTokens, setActiveTokens] = useState<
    { id: string; shareUrl: string; label: string; expiresAt: string; accessCount: number }[]
  >([]);
  const [tokensLoading, setTokensLoading] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [qrModalTab, setQrModalTab] = useState<"generate" | "manage">("generate");

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/login" });
    }
  }, [authLoading, user, navigate]);

  // Load data
  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [recordsRes, appointmentsRes, abhaRes] = await Promise.all([
        apiClient.records.list().catch(() => ({ data: { records: [] as RecordData[], pagination: { page: 1, limit: 20, total: 0, pages: 0 } } })),
        apiClient.appointments.list().catch(() => ({ data: [] as AppointmentData[] })),
        apiClient.abha.status().catch(() => null),
      ]);
      setRecords(recordsRes.data?.records || []);
      setAppointments((appointmentsRes.data as AppointmentData[]) || []);
      setAbhaStatus((abhaRes?.data as ABHAStatus | undefined) || null);
    } catch (error) {
      console.error("Error loading data:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate({ to: "/" });
  };

  const loadActiveTokens = async () => {
    try {
      setTokensLoading(true);
      const res = await apiClient.share.listTokens();
      // Backend returns array in data; mock may return { data: [...] } or bare []
      const list = Array.isArray(res) ? res : (res as any).data ?? [];
      setActiveTokens(list);
    } catch (err) {
      console.error("Failed to load active tokens:", err);
    } finally {
      setTokensLoading(false);
    }
  };

  const handleRevoke = async (tokenId: string) => {
    try {
      setRevoking(tokenId);
      await apiClient.share.revoke(tokenId);
      setActiveTokens((prev) => prev.filter((t) => t.id !== tokenId));
    } catch (err) {
      console.error("Failed to revoke token:", err);
    } finally {
      setRevoking(null);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AppIcon size={40} />
            <div>
              <h1 className="text-2xl font-bold text-primary">Dashboard</h1>
              <p className="text-muted-foreground">Welcome back, {user?.name}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border hover:bg-muted transition-colors"
          >
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Tabs */}
        <div className="flex gap-4 mb-8 border-b border-border">
          {["overview", "records", "appointments"].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab as any)}
              className={`px-4 py-2 font-medium transition-colors capitalize ${
                activeTab === tab
                  ? "text-primary border-b-2 border-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Overview Tab */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Profile Card */}
            <div className="bg-card border border-border rounded-lg p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center">
                  <User className="text-primary" size={24} />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Profile</p>
                  <p className="font-semibold">{user?.name}</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground mb-4">{user?.email}</p>
              <a href="/profile" className="text-primary text-sm font-medium hover:underline">
                Edit Profile →
              </a>
            </div>

            {/* ABHA Card */}
            <div className="bg-card border border-border rounded-lg p-6">
              <div className="flex items-center gap-3 mb-4">
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center ${
                    abhaStatus?.isLinked ? "bg-success/20" : "bg-warning/20"
                  }`}
                >
                  <IdCard
                    className={abhaStatus?.isLinked ? "text-success" : "text-warning"}
                    size={24}
                  />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">ABHA Status</p>
                  <p className="font-semibold">{abhaStatus?.isLinked ? "Linked" : "Not Linked"}</p>
                </div>
              </div>
              {abhaStatus?.isLinked ? (
                <p className="text-sm text-muted-foreground">ABHA: {abhaStatus.abhaId}</p>
              ) : (
                <button
                  onClick={() => navigate({ to: "/abha-link" })}
                  className="text-primary text-sm font-medium hover:underline"
                >
                  Link ABHA ID →
                </button>
              )}
            </div>

            {/* Records Card */}
            <div className="bg-card border border-border rounded-lg p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-accent/20 flex items-center justify-center">
                  <FileText className="text-accent" size={24} />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Health Records</p>
                  <p className="font-semibold text-2xl">{records.length}</p>
                </div>
              </div>
              <a
                href="#records"
                onClick={() => setActiveTab("records")}
                className="text-primary text-sm font-medium hover:underline"
              >
                View All →
              </a>
            </div>

            {/* Appointments Card */}
            <div className="bg-card border border-border rounded-lg p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-success/20 flex items-center justify-center">
                  <Calendar className="text-success" size={24} />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Appointments</p>
                  <p className="font-semibold text-2xl">{appointments.length}</p>
                </div>
              </div>
              <a
                href="#appointments"
                onClick={() => setActiveTab("appointments")}
                className="text-primary text-sm font-medium hover:underline"
              >
                View All →
              </a>
            </div>
          </div>
        )}

        {/* Records Tab */}
        {activeTab === "records" && (
          <div>
            <div className="mb-6 flex flex-wrap gap-3">
              {abhaStatus?.isLinked && (
                <button
                  onClick={async () => {
                    try {
                      setIsLoading(true);
                      const result = await apiClient.abha.getHealthRecords();
                      const fetched = (result as { data?: { records?: RecordData[] } }).data?.records;
                      if (fetched && fetched.length > 0) {
                        setRecords(fetched);
                      }
                    } catch (error) {
                      console.error("Error fetching health records:", error);
                    } finally {
                      setIsLoading(false);
                    }
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-accent text-accent-foreground rounded-lg hover:bg-accent/90 transition-colors"
                >
                  📥 Fetch from ABHA
                </button>
              )}
              <a
                href="/records/upload"
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
              >
                + Upload Record
              </a>
              <button
                onClick={() => {
                  setQrRecordId(null);
                  setQrData(null);
                  setQrError(null);
                  setQrModalTab("generate");
                  setShowQrModal(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-600 to-indigo-600 text-white rounded-lg hover:from-violet-700 hover:to-indigo-700 transition-all shadow-md hover:shadow-lg"
              >
                <QrCode size={18} />
                Generate QR
              </button>
            </div>
            {isLoading ? (
              <div className="text-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
              </div>
            ) : records.length === 0 ? (
              <div className="text-center py-12 bg-card border border-border rounded-lg">
                <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No health records yet</p>
              </div>
            ) : (
              <div className="space-y-4">
                {records.map((record) => (
                  <div
                    key={record._id}
                    className="bg-card border border-border rounded-lg p-4 hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-semibold text-foreground">{record.title}</h3>
                        <p className="text-sm text-muted-foreground capitalize">
                          {record.recordType.replace("_", " ")}
                        </p>
                        {record.doctor && (
                          <p className="text-sm text-body mt-2">
                            Dr. {record.doctor.name} • {record.doctor.hospital}
                          </p>
                        )}
                      </div>
                      <div className="text-right flex flex-col items-end gap-3">
                        <p className="text-sm text-muted-foreground">
                          {new Date(record.date).toLocaleDateString()}
                        </p>
                        <button
                          onClick={() => {
                            setQrRecordId(record._id);
                            setQrData(null);
                            setQrError(null);
                            setQrModalTab("generate");
                            setShowQrModal(true);
                          }}
                          className="flex items-center gap-1 text-xs px-2 py-1.5 bg-secondary text-secondary-foreground rounded hover:bg-secondary/80 transition-colors"
                          title="Generate QR to share this record"
                        >
                          <QrCode size={14} /> Share
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Appointments Tab */}
        {activeTab === "appointments" && (
          <div>
            <div className="mb-6">
              <a
                href="/appointments/book"
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
              >
                + Book Appointment
              </a>
            </div>
            {isLoading ? (
              <div className="text-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
              </div>
            ) : appointments.length === 0 ? (
              <div className="text-center py-12 bg-card border border-border rounded-lg">
                <Calendar className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No appointments scheduled</p>
              </div>
            ) : (
              <div className="space-y-4">
                {appointments.map((apt) => (
                  <div
                    key={apt._id}
                    className={`bg-card border border-border rounded-lg p-4 hover:shadow-md transition-shadow ${
                      apt.status === "completed" ? "opacity-60" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <h3 className="font-semibold text-foreground">{apt.reason}</h3>
                          <span
                            className={`text-xs px-2 py-1 rounded-full capitalize ${
                              apt.status === "scheduled"
                                ? "bg-blue-100 text-blue-700"
                                : apt.status === "completed"
                                  ? "bg-green-100 text-green-700"
                                  : "bg-red-100 text-red-700"
                            }`}
                          >
                            {apt.status}
                          </span>
                        </div>
                        {typeof apt.doctorId === 'object' && apt.doctorId && (
                          <p className="text-sm text-body">Doctor: {(apt.doctorId as { name?: string }).name}</p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-foreground">
                          {new Date(apt.appointmentDate).toLocaleDateString()}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {new Date(apt.appointmentDate).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ── QR Code Modal ─────────────────────────────────────────────── */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowQrModal(false)}
          />

          {/* Modal */}
          <div className="relative bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md p-6 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            {/* Close button */}
            <button
              onClick={() => setShowQrModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-muted transition-colors"
            >
              <X size={18} />
            </button>

            <div className="text-center mb-4">
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center mx-auto mb-4 shadow-lg">
                <QrCode className="text-white" size={28} />
              </div>
              <h2 className="text-xl font-bold text-foreground mb-1">
                {qrRecordId ? "Share Medical Record" : "Share Medical History"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {qrRecordId
                  ? "Generate a QR code so that anyone who scans it can view this specific record."
                  : "Generate a QR code so that anyone who scans it can view your full medical timeline."}
              </p>
            </div>

            {/* ── Tab switcher ── */}
            <div className="flex rounded-lg bg-muted p-1 mb-5">
              <button
                onClick={() => setQrModalTab("generate")}
                className={`flex-1 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  qrModalTab === "generate"
                    ? "bg-card shadow text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <QrCode size={14} className="inline mr-1.5" />
                Generate
              </button>
              <button
                onClick={() => {
                  setQrModalTab("manage");
                  loadActiveTokens();
                }}
                className={`flex-1 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  qrModalTab === "manage"
                    ? "bg-card shadow text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Link2 size={14} className="inline mr-1.5" />
                My Links
              </button>
            </div>

            {/* ══════════════ GENERATE TAB ══════════════ */}
            {qrModalTab === "generate" && (
              <>
                {!qrData ? (
                  /* Step 1: Configure & Generate */
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Link expiry
                    </label>
                    <div className="grid grid-cols-4 gap-2 mb-5">
                      {[1, 6, 24, 72].map((h) => (
                        <button
                          key={h}
                          onClick={() => setQrExpiry(h)}
                          className={`py-2 rounded-lg text-sm font-medium transition-colors ${
                            qrExpiry === h
                              ? "bg-primary text-primary-foreground shadow-md"
                              : "bg-muted text-muted-foreground hover:bg-muted/80"
                          }`}
                        >
                          {h < 24 ? `${h}h` : `${h / 24}d`}
                        </button>
                      ))}
                    </div>

                    {/* Error banner */}
                    {qrError && (
                      <div className="flex items-start gap-2 bg-destructive/10 border border-destructive/30 text-destructive rounded-lg px-3 py-2.5 mb-4 text-sm">
                        <AlertCircle size={16} className="shrink-0 mt-0.5" />
                        <span>{qrError}</span>
                      </div>
                    )}

                    <button
                      disabled={qrLoading}
                      onClick={async () => {
                        try {
                          setQrError(null);
                          setQrLoading(true);
                          const payload: any = { expiryHours: qrExpiry };
                          if (qrRecordId) {
                            payload.recordId = qrRecordId;
                            payload.label = "Specific Record Share";
                          }
                          const result = await apiClient.share.generate(payload);
                          if (result.data) setQrData(result.data);
                        } catch (error: any) {
                          setQrError(
                            error?.message ||
                              "Failed to generate QR code. Please try again.",
                          );
                        } finally {
                          setQrLoading(false);
                        }
                      }}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-semibold hover:from-violet-700 hover:to-indigo-700 transition-all shadow-md hover:shadow-lg disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {qrLoading ? (
                        <>
                          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white" />
                          Generating…
                        </>
                      ) : (
                        <>
                          <QrCode size={18} />
                          Generate QR Code
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  /* Step 2: Show QR Code */
                  <div>
                    <div
                      ref={qrRef}
                      className="bg-white rounded-xl p-6 flex flex-col items-center mb-4 shadow-inner"
                    >
                      <QRCodeSVG
                        value={qrData.shareUrl}
                        size={200}
                        level="H"
                        includeMargin
                        imageSettings={{
                          src: "/images/icon-light.png",
                          height: 36,
                          width: 36,
                          excavate: true,
                        }}
                      />
                      <p className="text-xs text-slate-500 mt-3 text-center break-all max-w-[250px]">
                        {qrData.shareUrl}
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground mb-4">
                      <Clock size={12} />
                      Expires: {new Date(qrData.expiresAt).toLocaleString()}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(qrData.shareUrl);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        }}
                        className="flex items-center justify-center gap-2 py-2.5 rounded-lg border border-border hover:bg-muted transition-colors text-sm font-medium"
                      >
                        {copied ? (
                          <Check size={16} className="text-green-500" />
                        ) : (
                          <Copy size={16} />
                        )}
                        {copied ? "Copied!" : "Copy Link"}
                      </button>
                      <button
                        onClick={() => {
                          const svg = qrRef.current?.querySelector("svg");
                          if (!svg) return;
                          const serializer = new XMLSerializer();
                          const svgString = serializer.serializeToString(svg);
                          const canvas = document.createElement("canvas");
                          canvas.width = 300;
                          canvas.height = 300;
                          const ctx = canvas.getContext("2d");
                          const img = new Image();
                          img.onload = () => {
                            ctx?.drawImage(img, 0, 0, 300, 300);
                            const link = document.createElement("a");
                            link.download = "healthconnect-qr.png";
                            link.href = canvas.toDataURL("image/png");
                            link.click();
                          };
                          img.src =
                            "data:image/svg+xml;base64," +
                            btoa(unescape(encodeURIComponent(svgString)));
                        }}
                        className="flex items-center justify-center gap-2 py-2.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors text-sm font-medium"
                      >
                        <Download size={16} />
                        Download
                      </button>
                    </div>

                    <button
                      onClick={() => {
                        setQrData(null);
                        setQrError(null);
                        setCopied(false);
                      }}
                      className="w-full mt-3 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
                    >
                      Generate a new one
                    </button>
                  </div>
                )}
              </>
            )}

            {/* ══════════════ MANAGE / MY LINKS TAB ══════════════ */}
            {qrModalTab === "manage" && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm text-muted-foreground">
                    Active share links you've created
                  </p>
                  <button
                    onClick={loadActiveTokens}
                    disabled={tokensLoading}
                    className="p-1.5 rounded-lg hover:bg-muted transition-colors disabled:opacity-50"
                    title="Refresh"
                  >
                    <RefreshCw size={14} className={tokensLoading ? "animate-spin" : ""} />
                  </button>
                </div>

                {tokensLoading ? (
                  <div className="flex justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
                  </div>
                ) : activeTokens.length === 0 ? (
                  <div className="text-center py-10 bg-muted/40 rounded-xl border border-border">
                    <Link2 className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                    <p className="text-sm font-medium text-foreground">No active links</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Links you generate will appear here.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {activeTokens.map((t) => (
                      <li
                        key={t.id}
                        className="bg-muted/50 border border-border rounded-xl p-3 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-foreground truncate">
                            {t.label || "Medical History QR"}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                            <Clock size={11} />
                            Expires {new Date(t.expiresAt).toLocaleString()}
                          </p>
                          {t.accessCount > 0 && (
                            <p className="text-xs text-violet-600 mt-0.5">
                              {t.accessCount} scan{t.accessCount !== 1 ? "s" : ""}
                            </p>
                          )}
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(t.shareUrl);
                            }}
                            className="text-xs text-primary hover:underline mt-1 flex items-center gap-1"
                            title="Copy link"
                          >
                            <Copy size={10} />
                            Copy link
                          </button>
                        </div>
                        <button
                          onClick={() => handleRevoke(t.id)}
                          disabled={revoking === t.id}
                          className="shrink-0 p-1.5 rounded-lg text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50"
                          title="Revoke this link"
                        >
                          {revoking === t.id ? (
                            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-destructive" />
                          ) : (
                            <Trash2 size={15} />
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
