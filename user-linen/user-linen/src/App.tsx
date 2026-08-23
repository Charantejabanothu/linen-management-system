import Header from "./components/Header.tsx";
import Sidebar from "./components/Sidebar.tsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  AlertTriangle,
  Bed,
  BellRing,
  CalendarDays,
  CheckCircle2,
  ClipboardPenLine,
  FileText,
  MapPin,
  PackageCheck,
  Plus,
  RefreshCcw,
  Send,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react";

type LinenRequest = {
  id: number;
  user: string;
  userId?: string | null;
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

type UserNotification = {
  id: string;
  type: "request" | "complaint";
  title: string;
  message: string;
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

type DirtyCollectionLineItem = {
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

type FeedbackLinenItem = {
  itemType: string;
  quantity: number;
};

type DirtyCollectionRecord = {
  id: string;
  itemType: string;
  department: string;
  collectedBy: string;
  supportStaffId?: string | null;
  userId?: string | null;
  source?: "user" | "support" | "admin" | "manual" | string | null;
  quantity: number;
  damagedQuantity?: number;
  collectedAt: string;
};

const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const LOGIN_URL = import.meta.env.VITE_LOGIN_URL || "http://localhost:5173";
const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
const linenItemOptions = [
  "Ward Bed Sheets (Single)",
  "ICU Heavy-Duty Sheets",
  "Thermal Blankets",
  "Patient Gowns (Standard Unisex)",
  "Surgical Scrubs (Teal - M)",
  "Surgical Scrubs (Teal - L)",
  "Sterile OR Towels (Heavy)",
  "Standard Pillowcases",
];
const deliveryReminderPrefix = "Delivery reminder:";
const assignedRequestStatuses = new Set(["Accepted", "Issued", "Received"]);

const linenDisplayNames: Record<string, string> = {
  "Ward Bed Sheets (Single)": "Ward Bed Sheets (Single)",
  "ICU Heavy-Duty Sheets": "ICU Heavy-Duty Sheets",
  "Thermal Blankets": "Thermal Blankets",
  "Patient Gowns (Standard Unisex)": "Patient Gowns (Standard Unisex)",
  "Surgical Scrubs (Teal - M)": "Surgical Scrubs (Teal - M)",
  "Surgical Scrubs (Teal - L)": "Surgical Scrubs (Teal - L)",
  "Sterile OR Towels (Heavy)": "Sterile OR Towels (Heavy)",
  "Standard Pillowcases": "Standard Pillowcases",
};

const linenSizes: Record<string, string> = {
  "Ward Bed Sheets (Single)": "Single",
  "ICU Heavy-Duty Sheets": "Heavy-Duty",
  "Thermal Blankets": "Standard",
  "Patient Gowns (Standard Unisex)": "Universal",
  "Surgical Scrubs (Teal - M)": "M",
  "Surgical Scrubs (Teal - L)": "L",
  "Sterile OR Towels (Heavy)": "Heavy",
  "Standard Pillowcases": "Standard",
};

function createRequestLineItem(): RequestLineItem {
  return {
    id:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`,
    itemType: linenItemOptions[0],
    quantity: 0,
  };
}

function createDirtyCollectionLineItem(): DirtyCollectionLineItem {
  return {
    id:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`,
    itemType: linenItemOptions[0],
    quantity: 0,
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
        itemType: (match ? match[1] : part).trim(),
        quantity: match ? Number(match[2]) : fallbackQuantity,
      };
    })
    .filter((item) => item.itemType && Number.isFinite(item.quantity) && item.quantity > 0);

  return parts.length
    ? parts
    : [{ itemType: itemSummary.trim() || linenItemOptions[0], quantity: fallbackQuantity }];
}

function getAssignedLinens(requests: LinenRequest[]): AssignedLinen[] {
  return requests
    .filter((request) => assignedRequestStatuses.has(request.status))
    .flatMap((request) =>
      parseRequestItemSummary(request.item, request.quantity).map((item, index) => {
        const normalizedType = item.itemType in linenDisplayNames ? item.itemType : item.itemType;

        return {
          id: `${request.id}-${index}-${normalizedType}`,
          requestId: request.id,
          type: normalizedType,
          name: linenDisplayNames[normalizedType] || normalizedType,
          rfid: `REQ-${request.id}-${String(index + 1).padStart(2, "0")}`,
          size: linenSizes[normalizedType] || "Standard",
          wash: 0,
          quantity: item.quantity,
          roomNo: request.roomNo,
          location: request.location,
          assignedAt: request.createdAt,
        };
      }),
    );
}

function getReceivedLinenSummary(assignedLinens: AssignedLinen[]) {
  const summary = new Map<string, number>();

  assignedLinens.forEach((item) => {
    summary.set(item.type, (summary.get(item.type) || 0) + Math.max(Number(item.quantity || 0), 0));
  });

  return Array.from(summary, ([itemType, quantity]) => ({ itemType, quantity }))
    .sort((first, second) => first.itemType.localeCompare(second.itemType));
}

function getOrderedFeedbackItems(requests: LinenRequest[]): FeedbackLinenItem[] {
  const orderedItems = new Map<string, number>();

  requests.forEach((request) => {
    parseRequestItemSummary(request.item, request.quantity).forEach((item) => {
      orderedItems.set(item.itemType, (orderedItems.get(item.itemType) || 0) + item.quantity);
    });
  });

  return Array.from(orderedItems, ([itemType, quantity]) => ({ itemType, quantity }))
    .sort((first, second) => first.itemType.localeCompare(second.itemType));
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

function getUserRequestStatusLabel(status: string) {
  return status === "Accepted" ? "In Process" : status;
}

function getUserRequestStatusClass(status: string) {
  return (status === "Accepted" ? "In Process" : status)
    .toLowerCase()
    .replace(/\s+/g, "-");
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
  const shouldShowLoginToast = params.get("loginSuccess") === "true";

  if (authenticated && (!queryUserId || queryUserRole !== "user")) {
    sessionStorage.removeItem("isAuthenticated");
    sessionStorage.removeItem("userRole");
    sessionStorage.removeItem("userId");
    sessionStorage.removeItem("userName");
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("userRole");
    localStorage.removeItem("userId");
    localStorage.removeItem("userName");
    window.history.replaceState(null, "", window.location.pathname);
    return null;
  }

  if (authenticated && queryUserId) {
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("userRole");
    localStorage.removeItem("userId");
    localStorage.removeItem("userName");
    sessionStorage.setItem("isAuthenticated", "true");
    sessionStorage.setItem("userRole", "user");
    sessionStorage.setItem("userId", queryUserId);
    sessionStorage.setItem("userName", queryUserName || queryUserId);
    if (shouldShowLoginToast) {
      sessionStorage.setItem("linenLoginSuccessToast", "Login successful");
    }
    window.history.replaceState(null, "", window.location.pathname);
  }

  const isAuthenticated = sessionStorage.getItem("isAuthenticated") === "true";
  const storedRole = sessionStorage.getItem("userRole");
  const storedUserId = sessionStorage.getItem("userId");

  if (!isAuthenticated || storedRole !== "user" || !storedUserId) {
    return null;
  }

  return {
    fullName:
      sessionStorage.getItem("userName") ||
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
  | "dirtyCollection"
  | "feedback"
  | "requests"
  | "notifications"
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
  dirtyCollection: "Dirty Collection",
  feedback: "Feedback & Rating",
  requests: "My Requests",
  notifications: "Notifications",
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
  const [loginSuccessToast, setLoginSuccessToast] = useState(() =>
    sessionStorage.getItem("linenLoginSuccessToast") || "",
  );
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
  const [complaintForm, setComplaintForm] = useState({ itemType: linenItemOptions[0], quantity: 1, roomNo: '', location: 'Pediatrics', description: '' });
  const [dirtyCollectionForm, setDirtyCollectionForm] = useState({
    items: [createDirtyCollectionLineItem()],
    damagedItems: [
      {
        ...createDirtyCollectionLineItem(),
        itemType: '',
        quantity: 0,
      },
    ],
    department: 'Pediatrics',
    collectedBy: currentUser?.fullName || '',
  });
  const [feedbackForm, setFeedbackForm] = useState({
    itemRatings: {} as Record<string, number>,
    comments: "",
  });
  const [requests, setRequests] = useState<LinenRequest[]>([]);
  const [requestError, setRequestError] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [acceptanceMessage, setAcceptanceMessage] = useState("");
  const [complaintResponseMessage, setComplaintResponseMessage] = useState("");
  const [userNotifications, setUserNotifications] = useState<UserNotification[]>([]);
  const [dirtyCollections, setDirtyCollections] = useState<DirtyCollectionRecord[]>([]);
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [complaintError, setComplaintError] = useState("");
  const [complaintMessage, setComplaintMessage] = useState("");
  const [submittingComplaint, setSubmittingComplaint] = useState(false);
  const [dirtyCollectionError, setDirtyCollectionError] = useState("");
  const [dirtyCollectionMessage, setDirtyCollectionMessage] = useState("");
  const [submittingDirtyCollection, setSubmittingDirtyCollection] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [submittingReminderId, setSubmittingReminderId] = useState<number | null>(null);
  const [submittingReceivedId, setSubmittingReceivedId] = useState<number | null>(null);
  const requestStatuses = useRef<Map<number, string>>(new Map());
  const requestStreamReady = useRef(false);
  const complaintResponses = useRef<Map<number, string>>(new Map());
  const complaintStreamReady = useRef(false);
  const reminderMessageTimeout = useRef<number | null>(null);

  useEffect(() => {
    if (!loginSuccessToast) {
      return;
    }

    sessionStorage.removeItem("linenLoginSuccessToast");
    const toastTimer = window.setTimeout(() => {
      setLoginSuccessToast("");
    }, 2600);

    return () => window.clearTimeout(toastTimer);
  }, [loginSuccessToast]);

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

  useEffect(() => {
    if (!acceptanceMessage) {
      return;
    }

    const hideToast = window.setTimeout(() => {
      setAcceptanceMessage("");
    }, 2000);

    return () => window.clearTimeout(hideToast);
  }, [acceptanceMessage]);

  useEffect(() => {
    if (!complaintResponseMessage) {
      return;
    }

    const hideToast = window.setTimeout(() => {
      setComplaintResponseMessage("");
    }, 2000);

    return () => window.clearTimeout(hideToast);
  }, [complaintResponseMessage]);

  const addUserNotification = useCallback((notification: Omit<UserNotification, "id" | "createdAt">) => {
    const messageId = `${notification.type}-${Date.now()}`;
    const nextNotification = {
      ...notification,
      id: messageId,
      createdAt: new Date().toISOString(),
    };

    setUserNotifications((currentNotifications) => [
      nextNotification,
      ...currentNotifications.filter(
        (currentNotification) =>
          currentNotification.type !== notification.type ||
          currentNotification.message !== notification.message,
      ),
    ].slice(0, 20));

    if (notification.type === "request") {
      setAcceptanceMessage(notification.message);
    } else {
      setComplaintResponseMessage(notification.message);
    }
  }, []);

  const assignedLinens = useMemo(() => getAssignedLinens(requests), [requests]);
  const receivedLinenSummary = useMemo(() => getReceivedLinenSummary(assignedLinens), [assignedLinens]);
  const userDirtyCollections = useMemo(
    () =>
      dirtyCollections.filter((record) => {
        const recordSource = String(record.source || "").toLowerCase();
        const belongsToCurrentUser =
          record.userId === currentUser?.userId ||
          record.supportStaffId === currentUser?.userId ||
          (!record.userId &&
            !record.supportStaffId &&
            recordSource === "user" &&
            record.collectedBy === currentUser?.fullName);

        return (
          belongsToCurrentUser &&
          (recordSource === "user" || !recordSource || recordSource === "manual")
        );
      }),
    [currentUser?.fullName, currentUser?.userId, dirtyCollections],
  );
  const collectedLinenQuantityByType = useMemo(() => {
    const summary = new Map<string, number>();

    userDirtyCollections.forEach((record) => {
      summary.set(
        record.itemType,
        (summary.get(record.itemType) || 0) + Math.max(Number(record.quantity || 0), 0),
      );
    });

    return summary;
  }, [userDirtyCollections]);
  const remainingIssuedLinenSummary = useMemo(
    () =>
      receivedLinenSummary
        .map((item) => ({
          itemType: item.itemType,
          quantity: Math.max(
            item.quantity - (collectedLinenQuantityByType.get(item.itemType) || 0),
            0,
          ),
        }))
        .filter((item) => item.quantity > 0),
    [collectedLinenQuantityByType, receivedLinenSummary],
  );
  const receivedLinenQuantityByType = useMemo(
    () => new Map(remainingIssuedLinenSummary.map((item) => [item.itemType, item.quantity])),
    [remainingIssuedLinenSummary],
  );
  const receivedLinenOptions = useMemo(
    () => remainingIssuedLinenSummary.map((item) => item.itemType),
    [remainingIssuedLinenSummary],
  );
  const receivedLinenOptionKey = receivedLinenOptions.join("|");
  const orderedFeedbackItems = useMemo(() => getOrderedFeedbackItems(requests), [requests]);
  const allOrderedItemsRated =
    orderedFeedbackItems.length > 0 &&
    orderedFeedbackItems.every((item) => Number(feedbackForm.itemRatings[item.itemType] || 0) > 0);
  const ratedFeedbackItemCount = orderedFeedbackItems.filter(
    (item) => Number(feedbackForm.itemRatings[item.itemType] || 0) > 0,
  ).length;
  const overallFeedbackRating =
    ratedFeedbackItemCount > 0
      ? orderedFeedbackItems.reduce(
          (sum, item) => sum + Number(feedbackForm.itemRatings[item.itemType] || 0),
          0,
        ) / ratedFeedbackItemCount
      : 0;
  const pipelineData = [
    { id: 1, step: 'Pickup Request', status: 'Completed', owner: 'Ops Team', lastUpdated: '2026-06-10', eta: '—', notes: 'Picked up from Ward A' },
    { id: 2, step: 'Transport to Laundry', status: 'In Progress', owner: 'Logistics', lastUpdated: '2026-06-11', eta: '2026-06-12', notes: 'En route to Main Laundry' },
    { id: 3, step: 'Wash Cycle', status: 'Pending', owner: 'Laundry', lastUpdated: '2026-06-11', eta: '2026-06-13', notes: 'Awaiting machine availability' },
    { id: 4, step: 'Quality Check', status: 'Pending', owner: 'QA', lastUpdated: '2026-06-11', eta: '2026-06-14', notes: '' },
    { id: 5, step: 'Return to Ward', status: 'Pending', owner: 'Logistics', lastUpdated: '2026-06-11', eta: '2026-06-15', notes: '' },
  ];

  useEffect(() => {
    setDirtyCollectionForm((current) => {
      if (receivedLinenOptions.length === 0) {
        return {
          ...current,
          items: current.items.map((item) => ({ ...item, itemType: "", quantity: 0 })),
          damagedItems: current.damagedItems.map((item) => ({ ...item, itemType: "", quantity: 0 })),
        };
      }

      const fallbackItemType = receivedLinenOptions[0];
      let changed = false;
      const nextItems = current.items.map((item) => {
        if (receivedLinenQuantityByType.has(item.itemType)) {
          return item;
        }

        changed = true;
        return {
          ...item,
          itemType: fallbackItemType,
          quantity: 0,
        };
      });
      const sourceDamagedItems = current.damagedItems.length
        ? current.damagedItems
        : [{ ...createDirtyCollectionLineItem(), itemType: fallbackItemType, quantity: 0 }];
      const nextDamagedItems = sourceDamagedItems.map((item) => {
        const itemType = receivedLinenQuantityByType.has(item.itemType)
          ? item.itemType
          : fallbackItemType;
        const damagedLimit = receivedLinenQuantityByType.get(itemType) || 0;

        return {
          ...item,
          itemType,
          quantity: Math.min(
            Math.max(0, Math.floor(Number(item.quantity) || 0)),
            damagedLimit,
          ),
        };
      });

      if (
        nextDamagedItems.length !== current.damagedItems.length ||
        nextDamagedItems.some((item, index) => {
          const currentItem = current.damagedItems[index];
          return (
            !currentItem ||
            item.itemType !== currentItem.itemType ||
            item.quantity !== currentItem.quantity
          );
        })
      ) {
        changed = true;
      }

      return changed
        ? {
            ...current,
            items: nextItems,
            damagedItems: nextDamagedItems,
          }
        : current;
    });
  }, [receivedLinenOptionKey, receivedLinenQuantityByType, receivedLinenOptions]);

  const loadDirtyCollections = useCallback(async () => {
    if (!currentUser) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/dirty-collections`, {
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not load dirty collection data");
      }

      setDirtyCollections(Array.isArray(data) ? (data as DirtyCollectionRecord[]) : []);
    } catch {
      setDirtyCollections([]);
    }
  }, [currentUser]);

  const loadRequests = useCallback(async (options?: { detectAccepted?: boolean; quiet?: boolean }) => {
    if (!currentUser) {
      return;
    }

    try {
      const requestParams = new URLSearchParams({
        user: currentUser.fullName,
        userId: currentUser.userId,
      });
      const response = await fetch(`${API_URL}/api/linen?${requestParams.toString()}`);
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
        addUserNotification({
          type: "request",
          title: "Request accepted",
          message: getAcceptanceMessage(newlyAcceptedRequest),
        });
      }
    } catch (error) {
      if (!options?.quiet) {
        setRequestError(
          error instanceof Error ? error.message : "Could not load request history",
        );
      }
    }
  }, [addUserNotification, currentUser]);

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
        addUserNotification({
          type: "complaint",
          title: "Admin response",
          message: newlyRespondedComplaint.responseMessage,
        });
      }
    } catch {
      // Keep the user page calm; the normal complaint submit flow still works.
    }
  }, [addUserNotification, currentUser]);

  useEffect(() => {
    if (!currentUser) {
      window.location.replace(getLocalFriendlyUrl(LOGIN_URL));
      return;
    }

    const initialRequestLoad = window.setTimeout(() => {
      void loadRequests();
      void loadDirtyCollections();
    }, 0);

    return () => {
      window.clearTimeout(initialRequestLoad);
    };
  }, [currentUser, loadDirtyCollections, loadRequests]);

  useEffect(() => {
    if (!currentUser) {
      return;
    }

    const refreshRequests = window.setInterval(() => {
      void loadRequests({ detectAccepted: true, quiet: true });
      void loadDirtyCollections();
    }, 5000);

    return () => {
      window.clearInterval(refreshRequests);
      requestStatuses.current = new Map();
      requestStreamReady.current = false;
    };
  }, [currentUser, loadDirtyCollections, loadRequests]);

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
          userId: currentUser.userId,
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
        itemType: linenItemOptions[0],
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

  const submitDirtyCollection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!currentUser) {
      window.location.replace(getLocalFriendlyUrl(LOGIN_URL));
      return;
    }

    const collectionDepartment = dirtyCollectionForm.department.trim();
    const memberName = dirtyCollectionForm.collectedBy.trim();
    const collectedItems = dirtyCollectionForm.items
      .map((item) => ({
        ...item,
        quantity: Math.max(0, Math.floor(Number(item.quantity) || 0)),
      }))
      .filter((item) => item.itemType && item.quantity > 0);
    const damagedItems = dirtyCollectionForm.damagedItems
      .map((item) => ({
        ...item,
        quantity: Math.max(0, Math.floor(Number(item.quantity) || 0)),
        damagedQuantity: Math.max(0, Math.floor(Number(item.quantity) || 0)),
      }))
      .filter((item) => item.itemType && item.quantity > 0);

    if (!collectionDepartment) {
      setDirtyCollectionError("Please enter the department.");
      return;
    }

    if (!memberName) {
      setDirtyCollectionError("Please enter the collected member name.");
      return;
    }

    if (receivedLinenOptions.length === 0) {
      setDirtyCollectionError("No issued linen is available for dirty collection.");
      return;
    }

    if (collectedItems.length === 0 && damagedItems.length === 0) {
      setDirtyCollectionError("Please add at least one collected item or damaged linen item.");
      return;
    }

    const submittedItems = [...collectedItems, ...damagedItems];
    const submittedQuantityByType = submittedItems.reduce((summary, item) => {
      summary.set(item.itemType, (summary.get(item.itemType) || 0) + item.quantity);
      return summary;
    }, new Map<string, number>());
    const overLimitItem =
      receivedLinenSummary.length > 0
        ? Array.from(submittedQuantityByType).find(
            ([itemType, quantity]) =>
              quantity > (receivedLinenQuantityByType.get(itemType) || 0),
          )
        : undefined;

    if (overLimitItem) {
      const [itemType, quantity] = overLimitItem;
      const receivedQuantity = receivedLinenQuantityByType.get(itemType) || 0;
      setDirtyCollectionError(
        `${itemType} issued remaining count is ${receivedQuantity}, but ${quantity} was entered.`,
      );
      return;
    }

    setSubmittingDirtyCollection(true);
    setDirtyCollectionError("");
    setDirtyCollectionMessage("");

    try {
      const collectedAt = new Date().toISOString();
      const newRecords: DirtyCollectionRecord[] = submittedItems.map((item, index) => ({
        id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2)}`,
        itemType: item.itemType,
        department: collectionDepartment,
        collectedBy: memberName,
        userId: currentUser.userId,
        source: "user",
        quantity: item.quantity,
        damagedQuantity: Number((item as { damagedQuantity?: number }).damagedQuantity || 0),
        collectedAt,
      }));

      const databaseSaveResponse = await fetch(`${API_URL}/api/dirty-collections`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          records: newRecords.map((record) => ({
            ...record,
            supportStaffId: currentUser.userId,
          })),
        }),
      });
      const databaseSaveData = await databaseSaveResponse.json();

      if (!databaseSaveResponse.ok) {
        throw new Error(databaseSaveData.message || "Could not save dirty collection data");
      }

      const savedRecords = Array.isArray(databaseSaveData.records)
        ? (databaseSaveData.records as DirtyCollectionRecord[])
        : newRecords;

      setDirtyCollections((currentRecords) => {
        const savedRecordIds = new Set(savedRecords.map((record) => String(record.id)));
        return [
          ...savedRecords,
          ...currentRecords.filter((record) => !savedRecordIds.has(String(record.id))),
        ];
      });
      void loadDirtyCollections();

      const remainingCollectedQuantity = new Map(submittedQuantityByType);
      const completedRequests: LinenRequest[] = [];
      const assignedRequestsByOldest = [...requests]
        .filter((request) => assignedRequestStatuses.has(request.status))
        .sort(
          (firstRequest, secondRequest) =>
            new Date(firstRequest.createdAt).getTime() - new Date(secondRequest.createdAt).getTime(),
        );

      for (const request of assignedRequestsByOldest) {
        const requestItems = parseRequestItemSummary(request.item, request.quantity);
        const canCompleteRequest = requestItems.every(
          (requestItem) =>
            (remainingCollectedQuantity.get(requestItem.itemType) || 0) >= requestItem.quantity,
        );

        if (!canCompleteRequest) {
          continue;
        }

        requestItems.forEach((requestItem) => {
          remainingCollectedQuantity.set(
            requestItem.itemType,
            Math.max((remainingCollectedQuantity.get(requestItem.itemType) || 0) - requestItem.quantity, 0),
          );
        });

        const statusResponse = await fetch(`${API_URL}/api/linen/${request.id}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "Completed" }),
        });
        const statusData = await statusResponse.json();

        if (statusResponse.ok && statusData.request) {
          completedRequests.push(statusData.request as LinenRequest);
        }
      }

      if (completedRequests.length > 0) {
        setRequests((currentRequests) =>
          currentRequests.map((request) => {
            const completedRequest = completedRequests.find((item) => item.id === request.id);
            return completedRequest || request;
          }),
        );
      }

      setDirtyCollectionForm({
        items: [
          {
            ...createDirtyCollectionLineItem(),
            itemType: receivedLinenOptions[0] || "",
          },
        ],
        damagedItems: [
          {
            ...createDirtyCollectionLineItem(),
            itemType: receivedLinenOptions[0] || "",
            quantity: 0,
          },
        ],
        department: collectionDepartment,
        collectedBy: memberName,
      });
      setDirtyCollectionMessage(
        completedRequests.length > 0
          ? "Dirty linen submitted and request history updated."
          : "Dirty linen collection submitted to admin.",
      );
      void loadRequests();
      void loadDirtyCollections();
    } catch (error) {
      setDirtyCollectionError(
        error instanceof Error ? error.message : "Could not submit dirty collection",
      );
    } finally {
      setSubmittingDirtyCollection(false);
    }
  };

  const updateDirtyCollectionLineItem = (
    id: string,
    updates: Partial<Omit<DirtyCollectionLineItem, "id">>,
  ) => {
    setDirtyCollectionForm((current) => ({
      ...current,
      items: current.items.map((item) =>
        item.id === id ? { ...item, ...updates } : item,
      ),
    }));
  };

  const addDirtyCollectionLineItem = () => {
    setDirtyCollectionForm((current) => ({
      ...current,
      items: [
        ...current.items,
        {
          ...createDirtyCollectionLineItem(),
          itemType: receivedLinenOptions[0] || "",
          quantity: 0,
        },
      ],
    }));
  };

  const removeDirtyCollectionLineItem = (id: string) => {
    setDirtyCollectionForm((current) => ({
      ...current,
      items:
        current.items.length > 1
          ? current.items.filter((item) => item.id !== id)
          : current.items,
    }));
  };

  const dirtyCollectionSelectOptions = receivedLinenOptions;

  const updateDamagedLinenLineItem = (
    id: string,
    updates: Partial<Omit<DirtyCollectionLineItem, "id">>,
  ) => {
    setDirtyCollectionForm((current) => ({
      ...current,
      damagedItems: current.damagedItems.map((item) =>
        item.id === id ? { ...item, ...updates } : item,
      ),
    }));
  };

  const addDamagedLinenLineItem = () => {
    setDirtyCollectionForm((current) => ({
      ...current,
      damagedItems: [
        ...current.damagedItems,
        {
          ...createDirtyCollectionLineItem(),
          itemType: receivedLinenOptions[0] || "",
          quantity: 0,
        },
      ],
    }));
  };

  const removeDamagedLinenLineItem = (id: string) => {
    setDirtyCollectionForm((current) => ({
      ...current,
      damagedItems:
        current.damagedItems.length > 1
          ? current.damagedItems.filter((item) => item.id !== id)
          : current.damagedItems,
    }));
  };

  const getDamagedLinenItemLimit = (itemType: string, lineItemId: string) => {
    const receivedQuantity = receivedLinenQuantityByType.get(itemType) || 0;
    const usedByCollectedRows = dirtyCollectionForm.items.reduce((sum, item) => {
      if (item.itemType !== itemType) {
        return sum;
      }

      return sum + Math.max(0, Math.floor(Number(item.quantity) || 0));
    }, 0);
    const usedByOtherDamagedRows = dirtyCollectionForm.damagedItems.reduce((sum, item) => {
      if (item.id === lineItemId || item.itemType !== itemType) {
        return sum;
      }

      return sum + Math.max(0, Math.floor(Number(item.quantity) || 0));
    }, 0);

    return Math.max(receivedQuantity - usedByCollectedRows - usedByOtherDamagedRows, 0);
  };

  const getDirtyCollectionItemLimit = (itemType: string, lineItemId: string) => {
    const receivedQuantity = receivedLinenQuantityByType.get(itemType) || 0;
    const usedByOtherRows = dirtyCollectionForm.items.reduce((sum, item) => {
      if (item.id === lineItemId || item.itemType !== itemType) {
        return sum;
      }

      return sum + Math.max(0, Math.floor(Number(item.quantity) || 0));
    }, 0);
    const damagedUsage = dirtyCollectionForm.damagedItems.reduce((sum, item) => {
      if (item.itemType !== itemType) {
        return sum;
      }

      return sum + Math.max(0, Math.floor(Number(item.quantity) || 0));
    }, 0);

    return Math.max(receivedQuantity - usedByOtherRows - damagedUsage, 0);
  };

  const hasPositiveRequestQuantity = requestForm.items.some(
    (item) => Math.max(0, Math.floor(Number(item.quantity) || 0)) > 0,
  );
  const hasPositiveDirtyCollectionQuantity =
    dirtyCollectionForm.items.some(
      (item) => Math.max(0, Math.floor(Number(item.quantity) || 0)) > 0,
    ) ||
    dirtyCollectionForm.damagedItems.some(
      (item) => Math.max(0, Math.floor(Number(item.quantity) || 0)) > 0,
    );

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

      const receivedMessage = "Received confirmed. Admin status updated to Issued.";
      setRequestMessage(receivedMessage);
      window.setTimeout(() => {
        setRequestMessage((currentMessage) =>
          currentMessage === receivedMessage ? "" : currentMessage,
        );
      }, 2000);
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

    try {
      if (orderedFeedbackItems.length === 0) {
        throw new Error("You can rate linen items after placing an order.");
      }

      const unratedItem = orderedFeedbackItems.find(
        (item) => Number(feedbackForm.itemRatings[item.itemType] || 0) <= 0,
      );

      if (unratedItem) {
        throw new Error(`Please select a star rating for ${unratedItem.itemType}.`);
      }

      const itemRatingLines = orderedFeedbackItems.map((item) => {
        const rating = Number(feedbackForm.itemRatings[item.itemType] || 0);
        return `${item.itemType}: ${rating}/5 (ordered qty ${item.quantity})`;
      });
      const averageRating = Math.max(1, Math.min(5, Math.round(overallFeedbackRating)));
      const feedbackComments = [
        "Item ratings:",
        ...itemRatingLines.map((line) => `- ${line}`),
        feedbackForm.comments.trim() ? "" : null,
        feedbackForm.comments.trim() ? `Comments: ${feedbackForm.comments.trim()}` : null,
      ]
        .filter((line): line is string => line !== null)
        .join("\n");

      const response = await fetch(`${API_URL}/api/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user: currentUser.fullName,
          userId: currentUser.userId,
          rating: averageRating,
          comments: feedbackComments,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not submit feedback");
      }

      setFeedbackForm({ itemRatings: {}, comments: "" });
    } catch (error) {
      setFeedbackError(
        error instanceof Error ? error.message : "Could not submit feedback",
      );
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem("isAuthenticated");
    sessionStorage.removeItem("userRole");
    sessionStorage.removeItem("userId");
    sessionStorage.removeItem("userName");
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("userRole");
    localStorage.removeItem("userId");
    localStorage.removeItem("userName");
    // Replace the protected page so the browser cannot return to stale portal state.
    window.location.replace(getLogoutUrl());
  };

  const handleNavigate = (nextPage: Page) => {
    setPage(nextPage);

    if (nextPage === "requests" || nextPage === "notifications") {
      void loadRequests();
    }

    if (nextPage === "notifications") {
      void loadComplaintResponses();
    }
  };

  if (!currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 p-6 text-center text-sm font-medium text-gray-600">
        Redirecting to login...
      </div>
    );
  }

  return (
    <div className="user-shell flex min-h-screen min-w-0 flex-col bg-gray-50">
        {loginSuccessToast && (
          <div
            className="fixed right-4 top-4 z-[100] rounded-lg border border-emerald-200 bg-emerald-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-950/20"
            role="status"
          >
            {loginSuccessToast}
          </div>
        )}
        <Header
          title={pageTitles[page]}
          userName={currentUser.fullName}
          userRole={currentUser.role}
          onMenuOpen={() => setSidebarOpen(true)}
          onNavigate={handleNavigate}
          onLogout={handleLogout}
          notificationCount={userNotifications.length}
        />
        {acceptanceMessage && (
          <div
            className="user-notification-toast fixed right-4 top-24 z-[90] flex max-w-sm items-start gap-3 rounded-xl border border-emerald-200 bg-white p-4 text-sm text-emerald-950 shadow-xl"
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
            className="user-notification-toast user-notification-toast-response fixed right-4 top-44 z-[90] flex max-w-sm items-start gap-3 rounded-xl border border-sky-200 bg-white p-4 text-sm text-sky-950 shadow-xl"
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
      <div className="user-content-shell flex min-w-0 flex-1">
        <Sidebar
          mobileOpen={sidebarOpen}
          page={page}
          onClose={() => setSidebarOpen(false)}
          onLogout={handleLogout}
          onNavigate={handleNavigate}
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
        <main className="user-main min-w-0 flex-1 px-4 pb-4 pt-2 sm:px-6 sm:pb-6 sm:pt-3 lg:px-9 lg:pb-10 lg:pt-9">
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
            <section className="user-page-section user-new-request-page w-full">
              <form onSubmit={submitRequest} className="user-request-form user-raise-request-form user-request-card">
                <div className="user-request-items">
                    {requestForm.items.map((lineItem, index) => (
                    <div key={lineItem.id} className="user-request-item-row">
                      <div className="user-request-item-type">
                        <label>Item Type {index + 1}</label>
                        <div className="user-select-shell">
                          <span className="user-field-leading-icon">
                            <Bed size={24} />
                          </span>
                          <select
                            value={lineItem.itemType}
                            onChange={(e) => updateRequestLineItem(lineItem.id, { itemType: e.target.value })}
                            className="user-field-control"
                          >
                            {linenItemOptions.map((itemOption) => (
                              <option key={itemOption} value={itemOption}>
                                {itemOption}
                              </option>
                            ))}
                          </select>
                        </div>
                        {index === requestForm.items.length - 1 && (
                          <div className="user-add-item-below-select">
                            <button
                              type="button"
                              onClick={addRequestLineItem}
                              className="user-add-item-button"
                            >
                              <Plus size={18} />
                              <span>Add Item</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="user-request-quantity">
                        <label>Quantity</label>
                        <div className="user-quantity-stepper">
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            min={0}
                            value={lineItem.quantity}
                            onChange={(event) => {
                              const nextValue = event.currentTarget.value.replace(/\D/g, "");

                              updateRequestLineItem(lineItem.id, {
                                quantity: nextValue === "" ? 0 : Number(nextValue),
                              });
                            }}
                            onBlur={() => {
                              if (lineItem.quantity < 0) {
                                updateRequestLineItem(lineItem.id, { quantity: 0 });
                              }
                            }}
                            aria-label={`Quantity for item ${index + 1}`}
                          />
                          <button
                            type="button"
                            disabled={lineItem.quantity <= 0}
                            onClick={() => updateRequestLineItem(lineItem.id, { quantity: Math.max(0, lineItem.quantity - 1) })}
                            aria-label={`Decrease quantity for item ${index + 1}`}
                          >
                            -
                          </button>
                          <button
                            type="button"
                            onClick={() => updateRequestLineItem(lineItem.id, { quantity: lineItem.quantity + 1 })}
                            aria-label={`Increase quantity for item ${index + 1}`}
                          >
                            +
                          </button>
                        </div>
                      </div>

                        <button
                          type="button"
                          disabled={requestForm.items.length === 1}
                          onClick={() => removeRequestLineItem(lineItem.id)}
                        className="user-remove-item-button"
                        >
                        <Trash2 size={18} />
                        <span>Remove</span>
                        </button>
                      </div>
                    ))}
                </div>

                <div className="user-request-grid">
                  <label className="user-field">
                    <span className="user-field-label">
                      <ClipboardPenLine size={21} />
                      Room No.
                    </span>
                  <input
                    required
                    value={requestForm.roomNo}
                    onChange={(e) => setRequestForm({ ...requestForm, roomNo: e.target.value })}
                    placeholder="e.g. 203"
                      className="user-field-control"
                  />
                  </label>

                  <label className="user-field user-field-priority">
                    <span className="user-field-label">
                      <ShieldCheck size={21} />
                      Priority
                    </span>
                    <select value={requestForm.priority} onChange={(e) => setRequestForm({ ...requestForm, priority: e.target.value })} className="user-field-control">
                    <option>Low</option>
                    <option>Normal</option>
                    <option>High</option>
                    <option>Urgent</option>
                  </select>
                  </label>

                  <label className="user-field user-field-location">
                    <span className="user-field-label">
                      <MapPin size={21} />
                      Location / Department
                    </span>
                  <select
                    value={requestForm.location}
                    onChange={(e) => setRequestForm({ ...requestForm, location: e.target.value })}
                      className="user-field-control"
                  >
                    {departmentOptions.map((department) => (
                      <option key={department} value={department}>
                        {department}
                      </option>
                    ))}
                  </select>
                  </label>

                  <label className="user-field user-field-date">
                    <span className="user-field-label">
                      <CalendarDays size={21} />
                      Desired Date
                    </span>
                    <input type="date" value={requestForm.desiredDate} onChange={(e) => setRequestForm({ ...requestForm, desiredDate: e.target.value })} className="user-field-control" />
                  </label>

                  <label className="user-field user-field-notes">
                    <span className="user-field-label">
                      <FileText size={21} />
                      Notes
                    </span>
                    <textarea value={requestForm.notes} onChange={(e) => setRequestForm({ ...requestForm, notes: e.target.value })} className="user-field-control" placeholder="Add any additional notes here..." rows={4} />
                  </label>
                </div>

                <div>
                  <button type="submit" disabled={submittingRequest || !hasPositiveRequestQuantity} className="user-submit-request-button">
                    <Send size={22} />
                    {submittingRequest ? "Submitting..." : "Submit Request"}
                  </button>
                </div>
                {requestError && <p className="user-request-error">{requestError}</p>}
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
                    {linenItemOptions.map((itemOption) => (
                      <option key={itemOption} value={itemOption}>
                        {itemOption}
                      </option>
                    ))}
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

          {page === 'dirtyCollection' && (
            <section className="user-page-section user-dirty-collection-page w-full">
              <form onSubmit={submitDirtyCollection} className="user-dirty-collection-card">
                <div className="user-dirty-items-panel">
                  <div className="user-dirty-panel-header">
                    <h3>Collected Items</h3>
                    <button
                      type="button"
                      onClick={addDirtyCollectionLineItem}
                      disabled={dirtyCollectionSelectOptions.length === 0}
                      className="user-dirty-add-button"
                    >
                      <Plus size={17} />
                      Add Item
                    </button>
                  </div>

                  <div className="user-dirty-items-list">
                    {dirtyCollectionForm.items.map((lineItem, index) => {
                      const hasReceivedLimit = receivedLinenQuantityByType.has(lineItem.itemType);
                      const itemLimit = hasReceivedLimit
                        ? getDirtyCollectionItemLimit(lineItem.itemType, lineItem.id)
                        : 0;
                      const maxInputQuantity = hasReceivedLimit
                        ? Math.max(itemLimit, 1)
                        : undefined;

                      return (
                        <div key={lineItem.id} className="user-dirty-item-row">
                          <label className="block">
                            <span className="user-dirty-label">Collected Cloth Item {index + 1}</span>
                            <select
                              value={lineItem.itemType}
                              disabled={dirtyCollectionSelectOptions.length === 0}
                              onChange={(event) =>
                                updateDirtyCollectionLineItem(lineItem.id, {
                                  itemType: event.target.value,
                                  quantity: 0,
                                })
                              }
                              className="user-dirty-input"
                            >
                              {dirtyCollectionSelectOptions.length === 0 && (
                                <option value="">No issued linen available</option>
                              )}
                              {dirtyCollectionSelectOptions.map((itemOption) => (
                                <option key={itemOption} value={itemOption}>
                                  {itemOption} - {receivedLinenQuantityByType.get(itemOption) || 0} issued
                                </option>
                              ))}
                            </select>
                            {remainingIssuedLinenSummary.length > 0 && (
                              <span className="mt-1 block text-xs font-semibold text-rose-700">
                                Issued remaining: {receivedLinenQuantityByType.get(lineItem.itemType) || 0}
                              </span>
                            )}
                            {remainingIssuedLinenSummary.length === 0 && (
                              <span className="mt-1 block text-xs font-semibold text-slate-500">
                                No issued linen available for dirty collection.
                              </span>
                            )}
                          </label>

                          <label className="block">
                            <span className="user-dirty-label">No. Collected</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              min={0}
                              max={maxInputQuantity}
                              disabled={dirtyCollectionSelectOptions.length === 0 || (hasReceivedLimit && itemLimit <= 0)}
                              value={lineItem.quantity}
                              onChange={(event) => {
                                const nextValue = event.currentTarget.value.replace(/\D/g, "");

                                updateDirtyCollectionLineItem(lineItem.id, {
                                  quantity: nextValue === "" ? 0 : Number(nextValue),
                                });
                              }}
                              onBlur={() => {
                                updateDirtyCollectionLineItem(lineItem.id, {
                                  quantity:
                                    maxInputQuantity === undefined
                                      ? Math.max(0, Math.floor(Number(lineItem.quantity) || 0))
                                      : Math.min(
                                          Math.max(0, Math.floor(Number(lineItem.quantity) || 0)),
                                          maxInputQuantity,
                                        ),
                                });
                              }}
                              className="user-dirty-input user-dirty-number"
                            />
                          </label>

                          <button
                            type="button"
                            disabled={dirtyCollectionForm.items.length === 1}
                            onClick={() => removeDirtyCollectionLineItem(lineItem.id)}
                            className="user-dirty-remove-button"
                          >
                            <Trash2 size={16} />
                            Remove
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="user-dirty-items-panel">
                  <div className="user-dirty-panel-header">
                    <h3>Damaged Linen</h3>
                    <button
                      type="button"
                      onClick={addDamagedLinenLineItem}
                      disabled={dirtyCollectionSelectOptions.length === 0}
                      className="user-dirty-add-button"
                    >
                      <Plus size={17} />
                      Add Item
                    </button>
                  </div>

                  <div className="user-dirty-items-list">
                    {dirtyCollectionForm.damagedItems.map((lineItem, index) => {
                      const damagedLimit = lineItem.itemType
                        ? getDamagedLinenItemLimit(lineItem.itemType, lineItem.id)
                        : 0;

                      return (
                        <div key={lineItem.id} className="user-dirty-item-row">
                          <label className="block">
                            <span className="user-dirty-label">Damaged Linen Item {index + 1}</span>
                            <select
                              value={lineItem.itemType}
                              disabled={dirtyCollectionSelectOptions.length === 0}
                              onChange={(event) =>
                                updateDamagedLinenLineItem(lineItem.id, {
                                  itemType: event.target.value,
                                  quantity: 0,
                                })
                              }
                              className="user-dirty-input"
                            >
                              {dirtyCollectionSelectOptions.length === 0 && (
                                <option value="">No issued linen available</option>
                              )}
                              {dirtyCollectionSelectOptions.map((itemOption) => (
                                <option key={itemOption} value={itemOption}>
                                  {itemOption} - {getDamagedLinenItemLimit(itemOption, lineItem.id)} available
                                </option>
                              ))}
                            </select>
                            {lineItem.itemType && (
                              <span className="mt-1 block text-xs font-semibold text-rose-700">
                                Issued available for damage update: {damagedLimit}
                              </span>
                            )}
                          </label>

                          <label className="block">
                            <span className="user-dirty-label">No. of Damaged Linen</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              min={0}
                              max={damagedLimit}
                              disabled={
                                dirtyCollectionSelectOptions.length === 0 ||
                                !lineItem.itemType ||
                                damagedLimit <= 0
                              }
                              value={lineItem.quantity}
                              onChange={(event) => {
                                const nextValue = event.currentTarget.value.replace(/\D/g, "");

                                updateDamagedLinenLineItem(lineItem.id, {
                                  quantity: nextValue === "" ? 0 : Number(nextValue),
                                });
                              }}
                              onBlur={() => {
                                updateDamagedLinenLineItem(lineItem.id, {
                                  quantity: Math.min(
                                    Math.max(0, Math.floor(Number(lineItem.quantity) || 0)),
                                    damagedLimit,
                                  ),
                                });
                              }}
                              className="user-dirty-input user-dirty-number"
                            />
                          </label>

                          <button
                            type="button"
                            disabled={dirtyCollectionForm.damagedItems.length === 1}
                            onClick={() => removeDamagedLinenLineItem(lineItem.id)}
                            className="user-dirty-remove-button"
                          >
                            <Trash2 size={16} />
                            Remove
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="user-dirty-meta-grid">
                  <label className="block">
                    <span className="user-dirty-label">Department</span>
                    <select
                      value={dirtyCollectionForm.department}
                      onChange={(event) =>
                        setDirtyCollectionForm({
                          ...dirtyCollectionForm,
                          department: event.target.value,
                        })
                      }
                      className="user-dirty-input"
                    >
                      {departmentOptions.map((department) => (
                        <option key={department} value={department}>
                          {department}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="user-dirty-label">Collected Member Name</span>
                    <input
                      type="text"
                      value={dirtyCollectionForm.collectedBy}
                      onChange={(event) =>
                        setDirtyCollectionForm({
                          ...dirtyCollectionForm,
                          collectedBy: event.target.value,
                        })
                      }
                      className="user-dirty-input"
                      placeholder="Enter member name"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={
                    submittingDirtyCollection ||
                    dirtyCollectionSelectOptions.length === 0 ||
                    !hasPositiveDirtyCollectionQuantity
                  }
                  className="user-dirty-submit-button"
                >
                  <Send size={17} />
                  {submittingDirtyCollection ? "Submitting..." : "Submit Dirty Collection"}
                </button>

                {dirtyCollectionMessage && (
                  <p className="user-dirty-message is-success">
                    {dirtyCollectionMessage}
                  </p>
                )}
                {dirtyCollectionError && (
                  <p className="user-dirty-message is-error">
                    {dirtyCollectionError}
                  </p>
                )}
              </form>
            </section>
          )}

          {page === 'feedback' && (
            <section className="user-page-section user-feedback-page w-full">
              <form onSubmit={submitFeedback} className="user-feedback-card grid w-full gap-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="user-feedback-heading">
                  <h2 className="text-xl font-semibold text-gray-900">Feedback & Rating</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Rate your linen service experience and share any comments with the admin team.
                  </p>
                </div>

                <div className="user-feedback-rating">
                  <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <label className="block text-sm font-semibold text-gray-800">Rate Ordered Linen Items</label>
                      <p className="mt-1 text-xs text-gray-500">
                        Only linen items from your request history are shown here.
                      </p>
                    </div>
                    {orderedFeedbackItems.length > 0 && (
                      <span className="text-xs font-semibold text-gray-500">
                        {orderedFeedbackItems.length} item{orderedFeedbackItems.length === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>

                  {orderedFeedbackItems.length === 0 ? (
                    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm font-semibold text-gray-600">
                      No ordered linen items found yet. Raise a request first, then come back to rate it.
                    </div>
                  ) : (
                    <div className="grid gap-3">
                      {orderedFeedbackItems.map((item) => {
                        const selectedRating = Number(feedbackForm.itemRatings[item.itemType] || 0);

                        return (
                          <div
                            key={item.itemType}
                            className="grid gap-3 rounded-lg border border-gray-200 bg-white p-3 sm:grid-cols-[1fr_auto] sm:items-center"
                          >
                            <div className="min-w-0">
                              <p className="break-words text-sm font-bold text-gray-900">{item.itemType}</p>
                              <p className="mt-1 text-xs font-semibold text-gray-500">Ordered quantity: {item.quantity}</p>
                            </div>
                            <div className="user-feedback-stars flex gap-1.5 sm:justify-end">
                              {[1, 2, 3, 4, 5].map((ratingValue) => (
                                <button
                                  key={ratingValue}
                                  type="button"
                                  onClick={() =>
                                    setFeedbackForm((current) => ({
                                      ...current,
                                      itemRatings: {
                                        ...current.itemRatings,
                                        [item.itemType]: ratingValue,
                                      },
                                    }))
                                  }
                                  className={`user-feedback-star-button rounded-lg border p-2 transition ${
                                    ratingValue <= selectedRating
                                      ? "is-selected border-amber-400 bg-amber-50 text-amber-500 shadow-sm shadow-amber-100"
                                      : "border-gray-200 bg-white text-gray-300 hover:bg-amber-50 hover:text-amber-300"
                                  }`}
                                  aria-label={`${ratingValue} star rating for ${item.itemType}`}
                                >
                                  <Star className="h-5 w-5" fill={ratingValue <= selectedRating ? "currentColor" : "none"} />
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {orderedFeedbackItems.length > 0 && !allOrderedItemsRated && (
                    <p className="mt-2 text-xs font-semibold text-amber-700">
                      Select stars for every ordered linen item to submit feedback.
                    </p>
                  )}
                  {orderedFeedbackItems.length > 0 && (
                    <div className="user-feedback-overall mt-4 rounded-lg border border-gray-200 bg-gray-50 p-3">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-sm font-bold text-gray-900">Overall Rating</p>
                          <p className="mt-1 text-xs font-semibold text-gray-500">
                            Auto calculated from {ratedFeedbackItemCount} of {orderedFeedbackItems.length} linen item ratings.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex gap-1">
                            {[1, 2, 3, 4, 5].map((ratingValue) => (
                              <Star
                                key={ratingValue}
                                className={`h-5 w-5 ${
                                  ratingValue <= Math.round(overallFeedbackRating)
                                    ? "text-amber-500"
                                    : "text-gray-300"
                                }`}
                                fill={ratingValue <= Math.round(overallFeedbackRating) ? "currentColor" : "none"}
                              />
                            ))}
                          </div>
                          <span className="min-w-12 text-right text-lg font-bold text-gray-900">
                            {overallFeedbackRating ? overallFeedbackRating.toFixed(1) : "0.0"}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="user-feedback-comments">
                  <label className="block text-sm font-medium text-gray-700">Comments</label>
                  <textarea
                    value={feedbackForm.comments}
                    onChange={(event) =>
                      setFeedbackForm({ ...feedbackForm, comments: event.target.value })
                    }
                    placeholder="Write your feedback here..."
                    className="user-feedback-textarea mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                    rows={2}
                  />
                </div>

                <div>
                  <button
                    type="submit"
                    disabled={submittingFeedback || orderedFeedbackItems.length === 0 || !allOrderedItemsRated}
                    className="user-feedback-submit rounded border border-gray-300 bg-white px-4 py-2 text-black hover:bg-gray-50 disabled:opacity-60"
                  >
                    {submittingFeedback ? "Submitting..." : "Submit Feedback"}
                  </button>
                </div>

                {feedbackError && <p className="user-feedback-message is-error rounded bg-red-50 p-3 text-sm text-red-700">{feedbackError}</p>}
              </form>
            </section>
          )}

          {page === 'notifications' && (
            <section className="user-page-section user-notifications-page w-full">
              <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900">Notifications</h2>
                    <p className="mt-1 text-sm text-gray-600">Latest request updates and admin responses.</p>
                  </div>
                  {userNotifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setUserNotifications([])}
                      className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                {userNotifications.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
                    <BellRing className="mx-auto text-gray-400" size={30} />
                    <p className="mt-3 text-sm font-semibold text-gray-700">No notifications yet.</p>
                    <p className="mt-1 text-sm text-gray-500">
                      Accepted requests and admin replies will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-3">
                    {userNotifications.map((notification) => (
                      <article
                        key={notification.id}
                        className="flex items-start gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
                      >
                        <span
                          className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                            notification.type === "request"
                              ? "bg-emerald-50 text-emerald-600"
                              : "bg-sky-50 text-sky-600"
                          }`}
                        >
                          {notification.type === "request" ? <PackageCheck size={21} /> : <AlertTriangle size={21} />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-bold text-gray-900">{notification.title}</h3>
                            <time className="text-xs font-medium text-gray-500">
                              {new Date(notification.createdAt).toLocaleString()}
                            </time>
                          </div>
                          <p className="mt-1 text-sm leading-relaxed text-gray-700">{notification.message}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {page === 'requests' && (
            <section className="user-page-section user-requests-page w-full">
              <div className="user-requests-card">
                <div className="user-requests-heading">
                  <button type="button" onClick={() => void loadRequests()} className="user-requests-refresh">
                    <RefreshCcw size={19} />
                    <span>Refresh</span>
                  </button>
                </div>
              {requestMessage && <p className="user-requests-message is-success">{requestMessage}</p>}
              {requestError && <p className="user-requests-message is-error">{requestError}</p>}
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
                        {getUserRequestStatusLabel(request.status)}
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

              <div className="user-table-wrap user-requests-table-wrap hidden overflow-x-auto sm:block">
                <table className="user-requests-table">
                  <thead>
                    <tr>
                      {["Request", "Requester", "Item", "Room", "Qty", "Priority", "Location", "Desired Date", "Notes", "Status", "Actions"].map((heading) => (
                        <th key={heading}>
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((request) => (
                      <tr key={request.id}>
                        <td>
                          <span className="user-request-id">#{request.id}</span>
                        </td>
                        <td>
                          <span className="user-request-requester">{request.user || currentUser.fullName}</span>
                        </td>
                        <td>
                          <span className="user-request-item-chip">
                            <span className="user-request-mini-icon is-item">
                              <Bed size={17} />
                            </span>
                            <span>{request.item}</span>
                          </span>
                        </td>
                        <td>
                          <span className="user-room-pill">{request.roomNo}</span>
                        </td>
                        <td>{request.quantity}</td>
                        <td>
                          <span className={`user-priority-pill is-${(request.priority || "Normal").toLowerCase()}`}>
                            {request.priority || "Normal"}
                          </span>
                        </td>
                        <td>
                          <span className="user-location-cell">
                            <span className="user-request-mini-icon is-location">
                              <MapPin size={17} />
                            </span>
                            <span>{request.location || "N/A"}</span>
                          </span>
                        </td>
                        <td>
                          <span className="user-date-cell">
                            <CalendarDays size={17} />
                            <span>{request.desiredDate || "N/A"}</span>
                          </span>
                        </td>
                        <td>
                          <span className="user-notes-cell">{request.notes || "N/A"}</span>
                        </td>
                        <td>
                          <span className={`user-status-pill is-${getUserRequestStatusClass(request.status)}`}>
                            {getUserRequestStatusLabel(request.status)}
                          </span>
                        </td>
                        <td>
                          <div className="user-request-actions">
                            <button
                              type="button"
                              disabled={submittingReminderId === request.id || !canSendDeliveryReminder(request)}
                              onClick={() => void sendDeliveryReminder(request)}
                              className="user-request-action-button is-reminder"
                            >
                              <BellRing size={16} />
                              {submittingReminderId === request.id ? "Sending..." : "Reminder"}
                            </button>
                            <button
                              type="button"
                              disabled={submittingReceivedId === request.id || !canConfirmDelivery(request)}
                              onClick={() => void confirmDeliveryReceived(request)}
                              className="user-request-action-button is-received"
                            >
                              <CheckCircle2 size={16} />
                              {submittingReceivedId === request.id ? "Saving..." : "Received"}
                            </button>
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
