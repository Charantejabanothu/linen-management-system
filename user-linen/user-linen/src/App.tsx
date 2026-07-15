import Header from "./components/Header.tsx";
import Sidebar from "./components/Sidebar.tsx";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { AlertTriangle, PackageCheck, RefreshCcw, Star } from "lucide-react";

type LinenRequest = {
  id: number;
  user: string;
  roomNo: string;
  item: string;
  quantity: number;
  status: string;
  priority: string;
  location: string | null;
  desiredDate: string | null;
  notes: string | null;
  createdAt: string;
};

type ComplaintUpdate = {
  id: number;
  user: string;
  userId?: string | null;
  roomNo: string;
  item: string;
  quantity: number;
  location?: string | null;
  description: string;
  status: string;
  responseMessage?: string | null;
  respondedAt?: string | null;
  createdAt: string;
};

type SessionUser = {
  fullName: string;
  userId: string;
  role: string;
};

type RequestLineItem = {
  id: string;
  itemType: string;
  quantity: number;
};

type AssignedLinen = {
  id: string;
  requestId: number;
  type: string;
  name: string;
  rfid: string;
  size: string;
  wash: number;
  quantity: number;
  roomNo: string;
  location: string | null;
  assignedAt: string;
};

function getDefaultApiUrl() {
  if (typeof window === "undefined") {
    return "http://localhost:5000";
  }

  return `${window.location.protocol}//${window.location.hostname || "localhost"}:5000`;
}

const API_URL = import.meta.env.VITE_API_URL || getDefaultApiUrl();
const LOGIN_URL = import.meta.env.VITE_LOGIN_URL || "http://localhost:5173";
const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
const linenItemOptions = ["BEDSHEET", "PILLOWCASE", "TOWEL", "GOWN", "OTHER"];
const deliveryReminderPrefix = "Delivery reminder:";
const assignedRequestStatuses = new Set(["Issued", "Received"]);

const linenDisplayNames: Record<string, string> = {
  BEDSHEET: "Premium Cotton Bedsheet",
  PILLOWCASE: "Hygienic Blue Pillowcase",
  TOWEL: "Hospital Bath Towel",
  GOWN: "Patient Gown",
  OTHER: "Assigned Linen Item",
};

const linenSizes: Record<string, string> = {
  BEDSHEET: "Twin XL",
  PILLOWCASE: "Standard",
  TOWEL: "Bath",
  GOWN: "Universal",
  OTHER: "Standard",
};

function createRequestLineItem(): RequestLineItem {
  return {
    id:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`,
    itemType: "BEDSHEET",
    quantity: 1,
  };
}

function normalizeRequestItems(items: RequestLineItem[]) {
  const groupedItems = new Map<string, number>();

  items.forEach((item) => {
    const itemType = item.itemType.trim();
    const quantity = Number(item.quantity);

    if (!itemType || !Number.isInteger(quantity) || quantity <= 0) {
      return;
    }

    groupedItems.set(itemType, (groupedItems.get(itemType) || 0) + quantity);
  });

  return Array.from(groupedItems, ([itemType, quantity]) => ({
    itemType,
    quantity,
  }));
}

function getRequestItemSummary(items: { itemType: string; quantity: number }[]) {
  return items.map((item) => `${item.itemType} x${item.quantity}`).join(", ");
}

function getTotalRequestQuantity(items: { quantity: number }[]) {
  return items.reduce((total, item) => total + item.quantity, 0);
}

function parseRequestItemSummary(itemSummary: string, fallbackQuantity: number) {
  const parts = itemSummary
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^(.*?)\s+x(\d+)$/i);
      return {
        itemType: (match ? match[1] : part).trim().toUpperCase(),
        quantity: match ? Number(match[2]) : fallbackQuantity,
      };
    })
    .filter((item) => item.itemType && Number.isFinite(item.quantity) && item.quantity > 0);

  return parts.length
    ? parts
    : [{ itemType: itemSummary.trim().toUpperCase() || "OTHER", quantity: fallbackQuantity }];
}

function getAssignedLinens(requests: LinenRequest[]): AssignedLinen[] {
  return requests
    .filter((request) => assignedRequestStatuses.has(request.status))
    .flatMap((request) =>
      parseRequestItemSummary(request.item, request.quantity).map((item, index) => {
        const normalizedType = item.itemType in linenDisplayNames ? item.itemType : "OTHER";

        return {
          id: `${request.id}-${index}-${normalizedType}`,
          requestId: request.id,
          type: normalizedType,
          name: linenDisplayNames[normalizedType],
          rfid: `REQ-${request.id}-${String(index + 1).padStart(2, "0")}`,
          size: linenSizes[normalizedType],
          wash: 0,
          quantity: item.quantity,
          roomNo: request.roomNo,
          location: request.location,
          assignedAt: request.createdAt,
        };
      }),
    );
}

function getAcceptanceMessage(request: LinenRequest) {
  return `Your request for ${request.item} is accepted and will be delivered in 15 minutes.`;
}

function canSendDeliveryReminder(request: LinenRequest) {
  return request.status === "Accepted";
}

function canConfirmDelivery(request: LinenRequest) {
  return request.status === "Accepted";
}

function getLocalFriendlyUrl(configuredUrl: string): string {
  const redirectUrl = new URL(configuredUrl, window.location.origin);

  if (localHosts.has(redirectUrl.hostname) && localHosts.has(window.location.hostname)) {
    redirectUrl.protocol = window.location.protocol;
    redirectUrl.hostname = window.location.hostname;
  }

  return redirectUrl.toString();
}

function getLogoutUrl(): string {
  const logoutUrl = new URL(getLocalFriendlyUrl(LOGIN_URL));
  logoutUrl.searchParams.set("logout", String(Date.now()));
  return logoutUrl.toString();
}

function getSessionUser(): SessionUser | null {
  const params = new URLSearchParams(window.location.search);
  const authenticated = params.get("auth") === "true";
  const queryUserName = params.get("userName");
  const queryUserId = params.get("userId");
  const queryUserRole = params.get("userRole");

  if (authenticated && (!queryUserId || queryUserRole !== "user")) {
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("userRole");
    localStorage.removeItem("userId");
    localStorage.removeItem("userName");
    window.history.replaceState(null, "", window.location.pathname);
    return null;
  }

  if (authenticated && queryUserId) {
    localStorage.setItem("isAuthenticated", "true");
    localStorage.setItem("userRole", "user");
    localStorage.setItem("userId", queryUserId);
    localStorage.setItem("userName", queryUserName || queryUserId);
    window.history.replaceState(null, "", window.location.pathname);
  }

  const isAuthenticated = localStorage.getItem("isAuthenticated") === "true";
  const storedRole = localStorage.getItem("userRole");
  const storedUserId = localStorage.getItem("userId");

  if (!isAuthenticated || storedRole !== "user" || !storedUserId) {
    return null;
  }

  return {
    fullName:
      localStorage.getItem("userName") ||
      storedUserId,
    userId: storedUserId,
    role: storedRole,
  };
}

export type Page =
  | "home"
  | "assigned"
  | "raise"
  | "complaint"
  | "feedback"
  | "requests"
  | "profile"
  | "settings"
  | "signout"
  | "patients"
  | "appointments"
  | "records"
  | "investigations"
  | "medication"
  | "tasks"
  | "pipeline"
  | "fleet";

const pageTitles: Record<Page, string> = {
  home: "Linen Dashboard",
  assigned: "My Assigned Linens",
  raise: "Raise New Request",
  complaint: "Report Complaint",
  feedback: "Feedback & Rating",
  requests: "My Requests",
  profile: "Profile",
  settings: "Settings",
  signout: "Signed Out",
  patients: "Patient Management",
  appointments: "Appointments",
  records: "Inventory Records",
  investigations: "Investigations",
  medication: "Medication",
  tasks: "Operations Tasks",
  pipeline: "Workflow Pipeline",
  fleet: "Linen Fleet Grid",
};

const departmentOptions = [
  "Pediatrics",
  "ICU",
  "Emergency",
  "General Ward",
  "Surgery",
  "Oncology",
  "Maternity",
  "Orthopedics",
  "Cardiology",
  "Housekeeping",
  "Laundry",
];

function App() {
  const [currentUser] = useState<SessionUser | null>(() => getSessionUser());
  const [page, setPage] = useState<Page>("raise");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [patientView, setPatientView] = useState<'register' | 'list' | 'history' | 'update'>('list');
  const [requestForm, setRequestForm] = useState({
    items: [createRequestLineItem()],
    roomNo: '',
    priority: 'Normal',
    location: 'Pediatrics',
    desiredDate: '',
    notes: '',
  });
  const [complaintForm, setComplaintForm] = useState({ itemType: 'BEDSHEET', quantity: 1, roomNo: '', location: 'Pediatrics', description: '' });
  const [feedbackForm, setFeedbackForm] = useState({ rating: 5, comments: "" });
  const [requests, setRequests] = useState<LinenRequest[]>([]);
  const [requestError, setRequestError] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [acceptanceMessage, setAcceptanceMessage] = useState("");
  const [complaintResponseMessage, setComplaintResponseMessage] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [complaintError, setComplaintError] = useState("");
  const [complaintMessage, setComplaintMessage] = useState("");
  const [submittingComplaint, setSubmittingComplaint] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [submittingReminderId, setSubmittingReminderId] = useState<number | null>(null);
  const [submittingReceivedId, setSubmittingReceivedId] = useState<number | null>(null);
  const requestStatuses = useRef<Map<number, string>>(new Map());
  const requestStreamReady = useRef(false);
  const complaintResponses = useRef<Map<number, string>>(new Map());
  const complaintStreamReady = useRef(false);
  const reminderMessageTimeout = useRef<number | null>(null);

  useEffect(() => {
    if (!submittingRequest) {
      return;
    }

    const resetSubmitting = window.setTimeout(() => {
      setSubmittingRequest(false);
      setRequestError("Request is taking too long. Please check My Requests or try again.");
    }, 12000);

    return () => window.clearTimeout(resetSubmitting);
  }, [submittingRequest]);

  useEffect(() => {
    return () => {
      if (reminderMessageTimeout.current !== null) {
        window.clearTimeout(reminderMessageTimeout.current);
      }
    };
  }, []);
  const assignedLinens = getAssignedLinens(requests);
  const pipelineData = [
    { id: 1, step: 'Pickup Request', status: 'Completed', owner: 'Ops Team', lastUpdated: '2026-06-10', eta: '—', notes: 'Picked up from Ward A' },
    { id: 2, step: 'Transport to Laundry', status: 'In Progress', owner: 'Logistics', lastUpdated: '2026-06-11', eta: '2026-06-12', notes: 'En route to Main Laundry' },
    { id: 3, step: 'Wash Cycle', status: 'Pending', owner: 'Laundry', lastUpdated: '2026-06-11', eta: '2026-06-13', notes: 'Awaiting machine availability' },
    { id: 4, step: 'Quality Check', status: 'Pending', owner: 'QA', lastUpdated: '2026-06-11', eta: '2026-06-14', notes: '' },
    { id: 5, step: 'Return to Ward', status: 'Pending', owner: 'Logistics', lastUpdated: '2026-06-11', eta: '2026-06-15', notes: '' },
  ];

  const loadRequests = useCallback(async (options?: { detectAccepted?: boolean; quiet?: boolean }) => {
    if (!currentUser) {
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/api/linen?user=${encodeURIComponent(currentUser.fullName)}`,
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not load request history");
      }
      const userRequests = data as LinenRequest[];
      const newlyAcceptedRequest =
        options?.detectAccepted && requestStreamReady.current
          ? userRequests.find(
              (request) =>
                request.status === "Accepted" &&
                requestStatuses.current.get(request.id) !== "Accepted",
            )
          : undefined;

      requestStatuses.current = new Map(
        userRequests.map((request) => [request.id, request.status]),
      );
      requestStreamReady.current = true;
      setRequests(userRequests);
      setRequestError("");

      if (newlyAcceptedRequest) {
        setAcceptanceMessage(getAcceptanceMessage(newlyAcceptedRequest));
      }
    } catch (error) {
      if (!options?.quiet) {
        setRequestError(
          error instanceof Error ? error.message : "Could not load request history",
        );
      }
    }
  }, [currentUser]);

  const loadComplaintResponses = useCallback(async () => {
    if (!currentUser) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/complaints`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not load complaint updates");
      }

      const userComplaints = (data as ComplaintUpdate[]).filter(
        (complaint) =>
          complaint.user === currentUser.fullName ||
          complaint.userId === currentUser.userId,
      );
      const newlyRespondedComplaint = complaintStreamReady.current
        ? userComplaints.find((complaint) => {
            const responseMessage = complaint.responseMessage || "";
            return (
              responseMessage &&
              complaintResponses.current.get(complaint.id) !== responseMessage
            );
          })
        : undefined;

      complaintResponses.current = new Map(
        userComplaints.map((complaint) => [
          complaint.id,
          complaint.responseMessage || "",
        ]),
      );
      complaintStreamReady.current = true;

      if (newlyRespondedComplaint?.responseMessage) {
        setComplaintResponseMessage(newlyRespondedComplaint.responseMessage);
      }
    } catch {
      // Keep the user page calm; the normal complaint submit flow still works.
    }
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) {
      window.location.replace(getLocalFriendlyUrl(LOGIN_URL));
      return;
    }

    void loadRequests();
  }, [currentUser, loadRequests]);

  useEffect(() => {
    if (!currentUser) {
      return;
    }

    const refreshRequests = window.setInterval(() => {
      void loadRequests({ detectAccepted: true, quiet: true });
    }, 5000);

    return () => {
      window.clearInterval(refreshRequests);
      requestStatuses.current = new Map();
      requestStreamReady.current = false;
    };
  }, [currentUser, loadRequests]);

  useEffect(() => {
    if (!currentUser) {
      return;
    }

    void loadComplaintResponses();
    const refreshComplaints = window.setInterval(() => {
      void loadComplaintResponses();
    }, 7000);

    return () => {
      window.clearInterval(refreshComplaints);
      complaintResponses.current = new Map();
      complaintStreamReady.current = false;
    };
  }, [currentUser, loadComplaintResponses]);

  const submitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!currentUser) {
      window.location.replace(getLocalFriendlyUrl(LOGIN_URL));
      return;
    }

    setSubmittingRequest(true);
    setRequestError("");
    setRequestMessage("");

    try {
      const requestItems = normalizeRequestItems(requestForm.items);
      const itemSummary = getRequestItemSummary(requestItems);
      const totalQuantity = getTotalRequestQuantity(requestItems);

      if (!itemSummary || totalQuantity <= 0) {
        throw new Error("Add at least one item with a positive quantity");
      }

      const submitController = new AbortController();
      const submitTimeout = window.setTimeout(() => submitController.abort(), 10000);
      const response = await fetch(`${API_URL}/api/linen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: submitController.signal,
        body: JSON.stringify({
          user: currentUser.fullName,
          roomNo: requestForm.roomNo,
          item: itemSummary,
          quantity: totalQuantity,
          priority: requestForm.priority,
          location: requestForm.location,
          desiredDate: requestForm.desiredDate,
          notes: requestForm.notes,
        }),
      });
      window.clearTimeout(submitTimeout);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not submit request");
      }
      const submittedRequest = data.request as LinenRequest | undefined;
      if (submittedRequest) {
        setRequests((currentRequests) => [
          submittedRequest,
          ...currentRequests.filter((request) => request.id !== submittedRequest.id),
        ]);
      }
      setRequestMessage("Request submitted and sent to the admin.");
      setRequestForm({
        items: [createRequestLineItem()],
        roomNo: "",
        priority: "Normal",
        location: requestForm.location,
        desiredDate: "",
        notes: "",
      });
      setSubmittingRequest(false);
      setPage("requests");
      void loadRequests();
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setSubmittingRequest(false);
        setRequestError("Request submit timed out. Please refresh and try again.");
        return;
      }

      setRequestError(
        error instanceof Error ? error.message : "Could not submit request",
      );
    } finally {
      setSubmittingRequest(false);
    }
  };

  const updateRequestLineItem = (
    id: string,
    updates: Partial<Omit<RequestLineItem, "id">>,
  ) => {
    setRequestForm((current) => ({
      ...current,
      items: current.items.map((item) =>
        item.id === id ? { ...item, ...updates } : item,
      ),
    }));
  };

  const addRequestLineItem = () => {
    setRequestForm((current) => ({
      ...current,
      items: [...current.items, createRequestLineItem()],
    }));
  };

  const removeRequestLineItem = (id: string) => {
    setRequestForm((current) => ({
      ...current,
      items:
        current.items.length > 1
          ? current.items.filter((item) => item.id !== id)
          : current.items,
    }));
  };

  const submitComplaint = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!currentUser) {
      window.location.replace(getLocalFriendlyUrl(LOGIN_URL));
      return;
    }

    setSubmittingComplaint(true);
    setComplaintError("");
    setComplaintMessage("");

    try {
      const response = await fetch(`${API_URL}/api/complaints`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user: currentUser.fullName,
          userId: currentUser.userId,
          item: complaintForm.itemType,
          quantity: complaintForm.quantity,
          roomNo: complaintForm.roomNo,
          location: complaintForm.location,
          description: complaintForm.description,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not submit complaint");
      }

      setComplaintMessage("Complaint submitted to the admin team.");
      setComplaintForm({
        itemType: "BEDSHEET",
        quantity: 1,
        roomNo: "",
        location: complaintForm.location,
        description: "",
      });
    } catch (error) {
      setComplaintError(
        error instanceof Error ? error.message : "Could not submit complaint",
      );
    } finally {
      setSubmittingComplaint(false);
    }
  };

  const sendDeliveryReminder = async (request: LinenRequest) => {
    if (!currentUser) {
      window.location.replace(getLocalFriendlyUrl(LOGIN_URL));
      return;
    }

    setSubmittingReminderId(request.id);
    setRequestError("");
    setRequestMessage("");

    try {
      const response = await fetch(`${API_URL}/api/complaints`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user: currentUser.fullName,
          userId: currentUser.userId,
          item: request.item,
          quantity: request.quantity,
          roomNo: request.roomNo,
          location: request.location || "",
          description:
            `${deliveryReminderPrefix} My accepted linen request was not delivered within the promised time. Please check and deliver it urgently.`,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not send reminder");
      }

      const reminderMessage = "Reminder sent to the admin team.";
      setRequestMessage(reminderMessage);

      if (reminderMessageTimeout.current !== null) {
        window.clearTimeout(reminderMessageTimeout.current);
      }

      reminderMessageTimeout.current = window.setTimeout(() => {
        setRequestMessage((currentMessage) =>
          currentMessage === reminderMessage ? "" : currentMessage,
        );
        reminderMessageTimeout.current = null;
      }, 1000);
    } catch (error) {
      setRequestError(
        error instanceof Error ? error.message : "Could not send reminder",
      );
    } finally {
      setSubmittingReminderId(null);
    }
  };

  const confirmDeliveryReceived = async (request: LinenRequest) => {
    if (!currentUser) {
      window.location.replace(getLocalFriendlyUrl(LOGIN_URL));
      return;
    }

    setSubmittingReceivedId(request.id);
    setRequestError("");
    setRequestMessage("");

    try {
      const response = await fetch(`${API_URL}/api/linen/${request.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Issued" }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not update delivery status");
      }

      const updatedRequest = data.request as LinenRequest | undefined;
      if (updatedRequest) {
        setRequests((currentRequests) =>
          currentRequests.map((currentRequest) =>
            currentRequest.id === updatedRequest.id ? updatedRequest : currentRequest,
          ),
        );
      }

      setRequestMessage("Received confirmed. Admin status updated to Issued.");
    } catch (error) {
      setRequestError(
        error instanceof Error ? error.message : "Could not update delivery status",
      );
    } finally {
      setSubmittingReceivedId(null);
    }
  };

  const submitFeedback = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!currentUser) {
      window.location.replace(getLocalFriendlyUrl(LOGIN_URL));
      return;
    }

    setSubmittingFeedback(true);
    setFeedbackError("");
    setFeedbackMessage("");

    try {
      const response = await fetch(`${API_URL}/api/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user: currentUser.fullName,
          userId: currentUser.userId,
          rating: feedbackForm.rating,
          comments: feedbackForm.comments,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not submit feedback");
      }

      setFeedbackMessage("Thank you. Your feedback was sent to the admin team.");
      setFeedbackForm({ rating: 5, comments: "" });
    } catch (error) {
      setFeedbackError(
        error instanceof Error ? error.message : "Could not submit feedback",
      );
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("userRole");
    localStorage.removeItem("userId");
    localStorage.removeItem("userName");
    // Replace the protected page so the browser cannot return to stale portal state.
    window.location.replace(getLogoutUrl());
  };

  if (!currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 p-6 text-center text-sm font-medium text-gray-600">
        Redirecting to login...
      </div>
    );
  }

  return (
    <div className="user-shell flex min-h-screen min-w-0 bg-gray-50">
      <div className="user-content-shell flex min-w-0 flex-1 flex-col">
        <Header
          title={pageTitles[page]}
          userName={currentUser.fullName}
          userRole={currentUser.role}
          onMenuOpen={() => setSidebarOpen(true)}
          onNavigate={setPage}
          onLogout={handleLogout}
        />
        {acceptanceMessage && (
          <div
            className="fixed right-4 top-4 z-50 flex max-w-sm items-start gap-3 rounded-xl border border-emerald-200 bg-white p-4 text-sm text-emerald-950 shadow-xl"
            role="status"
          >
            <PackageCheck className="mt-0.5 shrink-0 text-emerald-600" size={22} />
            <div className="min-w-0">
              <p className="font-bold">Request accepted</p>
              <p className="mt-1 leading-relaxed">{acceptanceMessage}</p>
            </div>
            <button
              type="button"
              className="ml-1 text-lg leading-none text-emerald-700"
              onClick={() => setAcceptanceMessage("")}
              aria-label="Dismiss acceptance message"
            >
              ×
            </button>
          </div>
        )}
        {complaintResponseMessage && (
          <div
            className="fixed right-4 top-24 z-50 flex max-w-sm items-start gap-3 rounded-xl border border-sky-200 bg-white p-4 text-sm text-sky-950 shadow-xl"
            role="status"
          >
            <AlertTriangle className="mt-0.5 shrink-0 text-sky-600" size={22} />
            <div className="min-w-0">
              <p className="font-bold">Admin response</p>
              <p className="mt-1 leading-relaxed">{complaintResponseMessage}</p>
            </div>
            <button
              type="button"
              className="ml-1 text-lg leading-none text-sky-700"
              onClick={() => setComplaintResponseMessage("")}
              aria-label="Dismiss admin response"
            >
              ×
            </button>
          </div>
        )}
        <Sidebar
          mobileOpen={sidebarOpen}
          page={page}
          onClose={() => setSidebarOpen(false)}
          onNavigate={(nextPage) => {
            setPage(nextPage);
            if (nextPage === "requests") {
              void loadRequests();
            }
          }}
        />
        <nav className="hidden" aria-label="User options">
          <button
            type="button"
            onClick={() => setPage("raise")}
            className={`rounded-lg border px-2 py-2 text-xs font-semibold ${
              page === "raise"
                ? "border-teal-600 bg-teal-50 text-teal-700"
                : "border-gray-200 bg-white text-gray-700"
            }`}
          >
            New Request
          </button>
          <button
            type="button"
            onClick={() => {
              setPage("requests");
              void loadRequests();
            }}
            className={`rounded-lg border px-2 py-2 text-xs font-semibold ${
              page === "requests"
                ? "border-teal-600 bg-teal-50 text-teal-700"
                : "border-gray-200 bg-white text-gray-700"
            }`}
          >
            Request History
          </button>
          <button
            type="button"
            onClick={() => setPage("complaint")}
            className={`rounded-lg border px-2 py-2 text-xs font-semibold ${
              page === "complaint"
                ? "border-teal-600 bg-teal-50 text-teal-700"
                : "border-gray-200 bg-white text-gray-700"
            }`}
          >
            Complaint
          </button>
        </nav>
        <main className="user-main min-w-0 px-4 pb-4 pt-2 sm:px-6 sm:pb-6 sm:pt-3 lg:px-10 lg:pb-10 lg:pt-3">
          <div className="hidden">
            <div className="mx-auto grid w-full max-w-4xl grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setPage('raise')}
                className={`min-h-11 rounded-lg border px-3 py-2 text-center text-sm font-semibold shadow-sm ${
                  page === 'raise'
                    ? 'border-teal-600 bg-teal-50 text-teal-700'
                    : 'border-gray-200 bg-white text-gray-700'
                }`}
              >
                Raise New Request
              </button>
              <button
                type="button"
                onClick={() => { setPage('requests'); void loadRequests(); }}
                className={`min-h-11 rounded-lg border px-3 py-2 text-center text-sm font-semibold shadow-sm ${
                  page === 'requests'
                    ? 'border-teal-600 bg-teal-50 text-teal-700'
                    : 'border-gray-200 bg-white text-gray-700'
                }`}
              >
                Request History
              </button>
              <button
                type="button"
                onClick={() => setPage('complaint')}
                className={`min-h-11 rounded-lg border px-3 py-2 text-center text-sm font-semibold shadow-sm ${
                  page === 'complaint'
                    ? 'border-teal-600 bg-teal-50 text-teal-700'
                    : 'border-gray-200 bg-white text-gray-700'
                }`}
              >
                Report Complaint
              </button>
            </div>
          </div>

          {page === 'home' && (
            <>
              <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-500">Assigned to You</span>
                    <PackageCheck size={20} className="text-teal-600" />
                  </div>
                  <p className="mt-3 text-3xl font-bold text-gray-900">{assignedLinens.length}</p>
                  <p className="mt-1 text-xs text-gray-400">Delivered linens assigned to you</p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-500">Active Requests</span>
                    <RefreshCcw size={20} className="text-blue-600" />
                  </div>
                  <p className="mt-3 text-3xl font-bold text-gray-900">{requests.length}</p>
                  <p className="mt-1 text-xs text-gray-400">{requests.filter((request) => request.status === "Pending").length} requests pending</p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-500">Total Wash Cycles</span>
                    <RefreshCcw size={20} className="text-purple-600" />
                  </div>
                  <p className="mt-3 text-3xl font-bold text-gray-900">22</p>
                  <p className="mt-1 text-xs text-gray-400">Across assigned items</p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-500">Items Needing Attention</span>
                    <AlertTriangle size={20} className="text-amber-500" />
                  </div>
                  <p className="mt-3 text-3xl font-bold text-gray-900">0</p>
                  <p className="mt-1 text-xs text-green-600">No issues reported</p>
                </div>
              </div>

              <div className="mt-8 mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold tracking-widest text-gray-500">CURRENTLY IN USE</h2>
                  <span className="text-sm text-gray-400">RFID Tagged Inventory</span>
                </div>
              </div>

              <div className="bg-white rounded shadow overflow-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">RFID</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Size</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Wash</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-100">
                    {assignedLinens.map((item) => (
                      <tr key={item.id}>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{item.type}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{item.name}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{item.rfid}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{item.size}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{item.wash} washes</td>
                      </tr>
                    ))}
                    {assignedLinens.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-6 py-10 text-center text-sm text-gray-500">
                          No assigned linens yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {page === 'patients' && (
            <section className="mt-8">
              <div className="grid gap-4">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap">
                  <button
                    onClick={() => setPatientView('register')}
                    className={`px-4 py-2 rounded ${patientView === 'register' ? 'bg-teal-600 text-white' : 'border bg-white'}`}>
                    Register Patient
                  </button>
                  <button
                    onClick={() => setPatientView('list')}
                    className={`px-4 py-2 rounded ${patientView === 'list' ? 'bg-teal-600 text-white' : 'border bg-white'}`}>
                    View Patient List
                  </button>
                  <button
                    onClick={() => setPatientView('history')}
                    className={`px-4 py-2 rounded ${patientView === 'history' ? 'bg-teal-600 text-white' : 'border bg-white'}`}>
                    Patient History
                  </button>
                  <button
                    onClick={() => setPatientView('update')}
                    className={`px-4 py-2 rounded ${patientView === 'update' ? 'bg-teal-600 text-white' : 'border bg-white'}`}>
                    Update Patient Details
                  </button>
                </div>

                <div className="bg-white p-4 rounded shadow">
                  {patientView === 'register' && (
                    <form className="space-y-3 max-w-md">
                      <div>
                        <label className="block text-sm text-gray-600">Full name</label>
                        <input className="w-full border rounded px-3 py-2" placeholder="e.g., John Doe" />
                      </div>
                      <div>
                        <label className="block text-sm text-gray-600">DOB</label>
                        <input className="w-full border rounded px-3 py-2" placeholder="YYYY-MM-DD" />
                      </div>
                      <div>
                        <label className="block text-sm text-gray-600">Department</label>
                        <input className="w-full border rounded px-3 py-2" placeholder="e.g., Pediatrics" />
                      </div>
                      <div>
                        <button className="px-4 py-2 bg-teal-600 text-white rounded">Register</button>
                      </div>
                    </form>
                  )}

                  {patientView === 'list' && (
                    <div>
                      <h3 className="font-medium mb-2">Patient List</h3>
                      <ul className="space-y-2">
                        <li className="p-3 border rounded">John Doe — MRN: 0001 — Pediatrics</li>
                        <li className="p-3 border rounded">Jane Smith — MRN: 0002 — Surgery</li>
                      </ul>
                    </div>
                  )}

                  {patientView === 'history' && (
                    <div>
                      <h3 className="font-medium mb-2">Patient History</h3>
                      <p className="text-sm text-gray-600">Select a patient from the list to view history (placeholder).</p>
                    </div>
                  )}

                  {patientView === 'update' && (
                    <div>
                      <h3 className="font-medium mb-2">Update Patient Details</h3>
                      <form className="space-y-3 max-w-md">
                        <div>
                          <label className="block text-sm text-gray-600">MRN</label>
                          <input className="w-full border rounded px-3 py-2" placeholder="Medical Record Number" />
                        </div>
                        <div>
                          <label className="block text-sm text-gray-600">Update Field</label>
                          <input className="w-full border rounded px-3 py-2" placeholder="e.g., Address" />
                        </div>
                        <div>
                          <button className="px-4 py-2 bg-teal-600 text-white rounded">Update</button>
                        </div>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {page === 'appointments' && (
            <section className="mt-8">
              <div className="grid gap-4">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap">
                  <button className="px-4 py-2 bg-teal-600 text-white rounded">Book Appointment</button>
                  <button className="px-4 py-2 border rounded">Today's Appointments</button>
                  <button className="px-4 py-2 border rounded">Upcoming Schedule</button>
                </div>
                <div className="bg-white p-4 rounded shadow">Appointment list / calendar goes here.</div>
              </div>
            </section>
          )}

          {page === 'records' && (
            <section className="mt-8">
              <div className="grid gap-4">
                <div className="bg-white p-4 rounded shadow">Inventory records, RFIDs, item history and stock levels.</div>
              </div>
            </section>
          )}

          {page === 'investigations' && (
            <section className="mt-8">
              <div className="bg-white p-4 rounded shadow">Lab test requests, scan/imaging reports, and results review.</div>
            </section>
          )}

          {page === 'medication' && (
            <section className="mt-8">
              <div className="bg-white p-4 rounded shadow">Prescriptions, medication history and drug information.</div>
            </section>
          )}

          {page === 'tasks' && (
            <section className="mt-8">
              <div className="bg-white p-4 rounded shadow">Pending linen operations, pickup/drop-off tasks and alerts.</div>
            </section>
          )}

          {page === 'pipeline' && (
            <section className="mt-8">
              <div className="bg-white rounded shadow overflow-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Step</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Owner</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Updated</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ETA</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-100">
                    {pipelineData.map((p) => (
                      <tr key={p.id}>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{p.step}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                          {p.status === 'Completed' && <span className="px-2 py-1 rounded-full bg-green-100 text-green-800">{p.status}</span>}
                          {p.status === 'In Progress' && <span className="px-2 py-1 rounded-full bg-yellow-100 text-yellow-800">{p.status}</span>}
                          {p.status === 'Pending' && <span className="px-2 py-1 rounded-full bg-gray-100 text-gray-800">{p.status}</span>}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{p.owner}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{p.lastUpdated}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{p.eta}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{p.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {page === 'fleet' && (
            <section className="mt-8">
              <div className="bg-white rounded shadow overflow-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">RFID</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Location</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Wash Count</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Updated</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-100">
                    <tr>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">RFID-BS-40192</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">Bedsheet</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">Pediatrics Ward</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className="px-2 py-1 rounded-full bg-green-100 text-green-800">In Use</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">14</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">2026-06-14</td>
                    </tr>
                    <tr>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">RFID-PC-10294</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">Pillowcase</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">Pediatrics Ward</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className="px-2 py-1 rounded-full bg-green-100 text-green-800">In Use</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">8</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">2026-06-14</td>
                    </tr>
                    <tr>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">RFID-TW-20831</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">Bath Towel</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">Main Laundry</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className="px-2 py-1 rounded-full bg-purple-100 text-purple-800">Washing</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">21</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">2026-06-13</td>
                    </tr>
                    <tr>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">RFID-GN-50347</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">Patient Gown</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">Central Storage</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className="px-2 py-1 rounded-full bg-white text-blue-800">Available</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">5</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">2026-06-12</td>
                    </tr>
                    <tr>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">RFID-BL-30418</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">Blanket</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">Ward A Collection</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className="px-2 py-1 rounded-full bg-orange-100 text-orange-800">Soiled</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">17</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">2026-06-14</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

            {page === 'profile' && (
              <section className="mt-8">
                <div className="bg-white p-6 rounded shadow max-w-lg">
                  <p className="text-lg font-medium">{currentUser.fullName}</p>
                  <p className="text-sm text-gray-500">Login ID: {currentUser.userId}</p>
                  <div className="mt-4">
                    <p className="text-sm">Role: {currentUser.role}</p>
                    <p className="text-sm">Request owner: {currentUser.fullName}</p>
                  </div>
                </div>
              </section>
            )}

            {page === 'settings' && (
              <section className="mt-8">
                <div className="bg-white p-6 rounded shadow max-w-lg">Application settings will go here.</div>
              </section>
            )}

            {page === 'signout' && (
              <section className="mt-8">
                <div className="bg-white p-6 rounded shadow max-w-lg">
                  <p className="mb-4">You are about to sign out.</p>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                  >
                    Logout
                  </button>
                </div>
              </section>
            )}

          {page === 'assigned' && (
            <section className="user-page-section mt-4 w-full">
              <div className="user-mobile-assigned-cards grid gap-2 sm:hidden">
                {assignedLinens.map((item) => (
                  <article key={item.id} className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase text-gray-400">{item.type}</p>
                        <h3 className="mt-1 truncate text-sm font-bold text-gray-900">{item.name}</h3>
                      </div>
                      <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-semibold text-gray-700">
                        Qty {item.quantity}
                      </span>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <dt className="font-medium uppercase text-gray-400">Request</dt>
                        <dd className="mt-0.5 font-semibold text-gray-800">#{item.requestId}</dd>
                      </div>
                      <div>
                        <dt className="font-medium uppercase text-gray-400">Room</dt>
                        <dd className="mt-0.5 font-semibold text-gray-800">{item.roomNo}</dd>
                      </div>
                      <div>
                        <dt className="font-medium uppercase text-gray-400">RFID</dt>
                        <dd className="mt-0.5 truncate font-semibold text-gray-800">{item.rfid}</dd>
                      </div>
                      <div>
                        <dt className="font-medium uppercase text-gray-400">Location</dt>
                        <dd className="mt-0.5 truncate font-semibold text-gray-800">{item.location || "N/A"}</dd>
                      </div>
                    </dl>
                  </article>
                ))}
                {assignedLinens.length === 0 && (
                  <div className="rounded border bg-white p-4 text-center text-sm text-gray-500">
                    No assigned linens available.
                  </div>
                )}
              </div>

              <div className="user-table-wrap hidden overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm sm:block">
                <table className="min-w-[900px] w-full divide-y divide-gray-200 text-left text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      {["Request", "Type", "Name", "Qty", "Room", "Location", "RFID", "Size", "Wash Count"].map((heading) => (
                        <th key={heading} className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {assignedLinens.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50">
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-gray-900">#{item.requestId}</td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-gray-900">{item.type}</td>
                        <td className="max-w-[16rem] px-4 py-3 font-medium text-gray-900">
                          <span className="block truncate">{item.name}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-700">{item.quantity}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-700">{item.roomNo}</td>
                        <td className="max-w-[10rem] px-4 py-3 text-gray-700">
                          <span className="block truncate">{item.location || "N/A"}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-gray-700">{item.rfid}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-700">{item.size}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-700">{item.wash} washes</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {assignedLinens.length === 0 && (
                  <div className="p-6 text-center text-sm text-gray-500">
                    No assigned linens available.
                  </div>
                )}
              </div>
            </section>
          )}

          {page === 'raise' && (
            <section className="user-page-section mt-2 w-full">
              <form onSubmit={submitRequest} className="user-request-form user-raise-request-form grid w-full gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <label className="block text-sm font-semibold text-gray-700">Request Items</label>
                    <button
                      type="button"
                      onClick={addRequestLineItem}
                      className="rounded border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-gray-50"
                    >
                      + Add Item
                    </button>
                  </div>

                  <div className="grid gap-2">
                    {requestForm.items.map((lineItem, index) => (
                      <div key={lineItem.id} className="grid gap-2 rounded-lg border border-gray-200 bg-gray-50 p-3 sm:grid-cols-[1fr_120px_auto] sm:items-end">
                        <div>
                          <label className="block text-xs text-gray-600">Item Type {index + 1}</label>
                          <select
                            value={lineItem.itemType}
                            onChange={(e) => updateRequestLineItem(lineItem.id, { itemType: e.target.value })}
                            className="w-full border rounded px-3 py-2"
                          >
                            {linenItemOptions.map((itemOption) => (
                              <option key={itemOption} value={itemOption}>
                                {itemOption}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs text-gray-600">Quantity</label>
                          <input
                            type="number"
                            min={1}
                            value={lineItem.quantity}
                            onChange={(e) => updateRequestLineItem(lineItem.id, { quantity: Number(e.target.value) })}
                            className="w-full border rounded px-3 py-2"
                          />
                        </div>

                        <button
                          type="button"
                          disabled={requestForm.items.length === 1}
                          onClick={() => removeRequestLineItem(lineItem.id)}
                          className="rounded border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                </div>

                <div>
                  <label className="block text-sm text-gray-600">Room No.</label>
                  <input
                    required
                    value={requestForm.roomNo}
                    onChange={(e) => setRequestForm({ ...requestForm, roomNo: e.target.value })}
                    placeholder="e.g. 203"
                    className="w-full border rounded px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-600">Priority</label>
                  <select value={requestForm.priority} onChange={(e) => setRequestForm({ ...requestForm, priority: e.target.value })} className="w-full border rounded px-3 py-2">
                    <option>Low</option>
                    <option>Normal</option>
                    <option>High</option>
                    <option>Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-gray-600">Location / Department</label>
                  <select
                    value={requestForm.location}
                    onChange={(e) => setRequestForm({ ...requestForm, location: e.target.value })}
                    className="w-full border rounded px-3 py-2"
                  >
                    {departmentOptions.map((department) => (
                      <option key={department} value={department}>
                        {department}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-gray-600">Desired Date</label>
                  <input type="date" value={requestForm.desiredDate} onChange={(e) => setRequestForm({ ...requestForm, desiredDate: e.target.value })} className="w-full border rounded px-3 py-2" />
                </div>

                <div>
                  <label className="block text-sm text-gray-600">Notes</label>
                  <textarea value={requestForm.notes} onChange={(e) => setRequestForm({ ...requestForm, notes: e.target.value })} className="w-full border rounded px-3 py-2" rows={4} />
                </div>

                <div className="sm:col-span-2">
                  <button type="submit" disabled={submittingRequest} className="rounded border border-gray-300 bg-white px-4 py-2 text-black hover:bg-gray-50 disabled:opacity-60">
                    {submittingRequest ? "Submitting..." : "Submit Request"}
                  </button>
                </div>
                {requestError && <p className="text-sm text-red-600">{requestError}</p>}
              </form>
            </section>
          )}

          {page === 'complaint' && (
            <section className="user-page-section mt-2 w-full">
              <form onSubmit={submitComplaint} className="user-request-form grid w-full gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm text-gray-600">Missing Linen Type</label>
                  <select
                    value={complaintForm.itemType}
                    onChange={(e) => setComplaintForm({ ...complaintForm, itemType: e.target.value })}
                    className="w-full border rounded px-3 py-2"
                  >
                    <option>BEDSHEET</option>
                    <option>PILLOWCASE</option>
                    <option>TOWEL</option>
                    <option>GOWN</option>
                    <option>OTHER</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-gray-600">Missing Quantity</label>
                  <input
                    type="number"
                    min={1}
                    value={complaintForm.quantity}
                    onChange={(e) => setComplaintForm({ ...complaintForm, quantity: Number(e.target.value) })}
                    className="w-full border rounded px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-600">Room No.</label>
                  <input
                    required
                    value={complaintForm.roomNo}
                    onChange={(e) => setComplaintForm({ ...complaintForm, roomNo: e.target.value })}
                    placeholder="e.g. 203"
                    className="w-full border rounded px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-600">Location / Department</label>
                  <select
                    value={complaintForm.location}
                    onChange={(e) => setComplaintForm({ ...complaintForm, location: e.target.value })}
                    className="w-full border rounded px-3 py-2"
                  >
                    {departmentOptions.map((department) => (
                      <option key={department} value={department}>
                        {department}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm text-gray-600">Complaint Details</label>
                  <textarea
                    required
                    value={complaintForm.description}
                    onChange={(e) => setComplaintForm({ ...complaintForm, description: e.target.value })}
                    placeholder="Describe which linen is missing and any useful details"
                    className="w-full border rounded px-3 py-2"
                    rows={4}
                  />
                </div>

                <div className="sm:col-span-2">
                  <button type="submit" disabled={submittingComplaint} className="rounded border border-gray-300 bg-white px-4 py-2 text-black hover:bg-gray-50 disabled:opacity-60">
                    {submittingComplaint ? "Submitting..." : "Submit Complaint"}
                  </button>
                </div>
                {complaintMessage && <p className="text-sm text-green-700 sm:col-span-2">{complaintMessage}</p>}
                {complaintError && <p className="text-sm text-red-600 sm:col-span-2">{complaintError}</p>}
              </form>
            </section>
          )}

          {page === 'feedback' && (
            <section className="user-page-section mt-2 w-full">
              <form onSubmit={submitFeedback} className="grid w-full max-w-2xl gap-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">Feedback & Rating</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Rate your linen service experience and share any comments with the admin team.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700">Rating</label>
                  <div className="mt-2 flex gap-2">
                    {[1, 2, 3, 4, 5].map((ratingValue) => (
                      <button
                        key={ratingValue}
                        type="button"
                        onClick={() => setFeedbackForm({ ...feedbackForm, rating: ratingValue })}
                        className={`rounded-lg border p-2 transition ${
                          ratingValue <= feedbackForm.rating
                            ? "border-amber-400 bg-amber-50 text-amber-500 shadow-sm shadow-amber-100"
                            : "border-gray-200 bg-white text-gray-300 hover:bg-amber-50 hover:text-amber-300"
                        }`}
                        aria-label={`${ratingValue} star rating`}
                      >
                        <Star className="h-6 w-6" fill={ratingValue <= feedbackForm.rating ? "currentColor" : "none"} />
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs font-medium text-gray-500">
                    Selected rating: {feedbackForm.rating} / 5
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700">Comments</label>
                  <textarea
                    value={feedbackForm.comments}
                    onChange={(event) =>
                      setFeedbackForm({ ...feedbackForm, comments: event.target.value })
                    }
                    placeholder="Write your feedback here..."
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                    rows={5}
                  />
                </div>

                <div>
                  <button
                    type="submit"
                    disabled={submittingFeedback}
                    className="rounded border border-gray-300 bg-white px-4 py-2 text-black hover:bg-gray-50 disabled:opacity-60"
                  >
                    {submittingFeedback ? "Submitting..." : "Submit Feedback"}
                  </button>
                </div>

                {feedbackMessage && <p className="rounded bg-green-50 p-3 text-sm text-green-700">{feedbackMessage}</p>}
                {feedbackError && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{feedbackError}</p>}
              </form>
            </section>
          )}

          {page === 'requests' && (
            <section className="user-page-section mt-8 w-full">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-xl font-semibold">Request History</h2>
                <button onClick={() => void loadRequests()} className="rounded border bg-white px-4 py-2 text-sm">Refresh</button>
              </div>
              {requestMessage && <p className="mb-4 rounded bg-green-50 p-3 text-sm text-green-700">{requestMessage}</p>}
              {requestError && <p className="mb-4 rounded bg-red-50 p-3 text-sm text-red-700">{requestError}</p>}
              <div className="user-mobile-request-cards grid gap-2 sm:hidden">
                {requests.map((request) => (
                  <article key={request.id} className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase text-gray-400">Request #{request.id}</p>
                        <h3 className="mt-1 text-sm font-bold text-gray-900">{request.item}</h3>
                        <p className="mt-1 truncate text-xs font-medium text-gray-700">
                          {request.user || currentUser.fullName}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-semibold text-gray-700">
                        {request.status}
                      </span>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <dt className="font-medium uppercase text-gray-400">Room</dt>
                        <dd className="mt-0.5 font-semibold text-gray-800">{request.roomNo}</dd>
                      </div>
                      <div>
                        <dt className="font-medium uppercase text-gray-400">Qty</dt>
                        <dd className="mt-0.5 font-semibold text-gray-800">{request.quantity}</dd>
                      </div>
                      <div>
                        <dt className="font-medium uppercase text-gray-400">Priority</dt>
                        <dd className="mt-0.5 font-semibold text-gray-800">{request.priority || "Normal"}</dd>
                      </div>
                      <div>
                        <dt className="font-medium uppercase text-gray-400">Location</dt>
                        <dd className="mt-0.5 truncate font-semibold text-gray-800">{request.location || "N/A"}</dd>
                      </div>
                    </dl>

                    {(request.desiredDate || request.notes) && (
                      <p className="mt-2 truncate text-xs text-gray-500">
                        {[request.desiredDate, request.notes].filter(Boolean).join(" | ")}
                      </p>
                    )}

                    {(canSendDeliveryReminder(request) || canConfirmDelivery(request)) && (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {canSendDeliveryReminder(request) && (
                          <button
                            type="button"
                            disabled={submittingReminderId === request.id}
                            onClick={() => void sendDeliveryReminder(request)}
                            className="w-full rounded border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-100 disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-50 disabled:text-gray-400"
                          >
                            {submittingReminderId === request.id ? "Sending..." : "Reminder"}
                          </button>
                        )}
                        {canConfirmDelivery(request) && (
                          <button
                            type="button"
                            disabled={submittingReceivedId === request.id}
                            onClick={() => void confirmDeliveryReceived(request)}
                            className="w-full rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-50 disabled:text-gray-400"
                          >
                            {submittingReceivedId === request.id ? "Saving..." : "Received"}
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                ))}
                {requests.length === 0 && !requestError && (
                  <p className="rounded border bg-white p-4 text-center text-sm text-gray-500">No requests submitted yet.</p>
                )}
              </div>

              <div className="user-table-wrap hidden overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm sm:block">
                <table className="min-w-[960px] w-full divide-y divide-gray-200 text-left text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      {["Request", "Requester", "Item", "Room", "Qty", "Priority", "Location", "Desired Date", "Notes", "Status", "Actions"].map((heading) => (
                        <th key={heading} className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {requests.map((request) => (
                      <tr key={request.id} className="hover:bg-gray-50">
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-gray-900">#{request.id}</td>
                        <td className="max-w-[11rem] px-4 py-3 font-medium text-gray-900">
                          <span className="block truncate">{request.user || currentUser.fullName}</span>
                        </td>
                        <td className="max-w-[10rem] px-4 py-3 font-medium text-gray-900">
                          <span className="block whitespace-normal">{request.item}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-700">{request.roomNo}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-700">{request.quantity}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-700">{request.priority || "Normal"}</td>
                        <td className="max-w-[10rem] px-4 py-3 text-gray-700">
                          <span className="block truncate">{request.location || "N/A"}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-700">{request.desiredDate || "N/A"}</td>
                        <td className="max-w-[14rem] px-4 py-3 text-gray-700">
                          <span className="block truncate">{request.notes || "N/A"}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="inline-flex rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700">
                            {request.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="flex items-center gap-2">
                          {canSendDeliveryReminder(request) && (
                            <button
                              type="button"
                              disabled={submittingReminderId === request.id}
                              onClick={() => void sendDeliveryReminder(request)}
                              className="rounded border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100 disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-50 disabled:text-gray-400"
                            >
                              {submittingReminderId === request.id ? "Sending..." : "Reminder"}
                            </button>
                          )}
                          {canConfirmDelivery(request) && (
                            <button
                              type="button"
                              disabled={submittingReceivedId === request.id}
                              onClick={() => void confirmDeliveryReceived(request)}
                              className="rounded border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-50 disabled:text-gray-400"
                            >
                              {submittingReceivedId === request.id ? "Saving..." : "Received"}
                            </button>
                          )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {requests.length === 0 && !requestError && (
                  <p className="p-6 text-center text-sm text-gray-500">No requests submitted yet.</p>
                )}
              </div>
              <ul className="hidden">
                <li className="p-4 bg-white border rounded">Request #123 — Bedsheet — Pending</li>
                <li className="p-4 bg-white border rounded">Request #122 — Pillowcase — Completed</li>
              </ul>
            </section>
          )}

        </main>
      </div>
    </div>
  );
}

export default App;
