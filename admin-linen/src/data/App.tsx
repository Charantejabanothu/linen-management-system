import React, { useEffect, useRef, useState } from 'react';
import { CleaningRecord, CycleTimingRule, DirtyCollectionRecord, LinenItem, LaundryBatch, StaffMember, StoreSubmissionRecord, SystemLog } from './types';
import { 
  initialLinenItems, 
  initialStaff, 
  initialBatches, 
  initialLogs 
} from './initialData';
import AnalyticsDashboard from '../components/AnalyticsDAshboard';
import InventoryTracker from '../components/inventoryTracker';
import LaundryCycle from '../components/LaundryCycle';
import { 
  BarChart3, 
  Inbox, 
  RefreshCw, 
  CheckCircle2,
  Users, 
  Wrench, 
  Clock, 
  AlertCircle,
  Eye,
  EyeOff,
  XCircle,
  HelpCircle,
  Sparkles,
  Shirt,
  MessageCircle,
  UserCircle,
  LogOut,
  Menu,
  Star
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type TabType =
  | 'analytics'
  | 'requests'
  | 'request-history'
  | 'masters'
  | 'complaints'
  | 'feedback'
  | 'inventory'
  | 'collection-history'
  | 'cycles'
  | 'daily-report';

const cycleStatusOrder: LaundryBatch['status'][] = [
  'pending',
  'washing',
  'drying',
  'folding',
  'completed',
];

function getAutomaticCycleStatus(
  elapsedMinutes: number,
  estimatedMinutes: number,
  timingRules: CycleTimingRule[],
): LaundryBatch['status'] {
  const lastRuleEnd = Math.max(...timingRules.map((timingRule) => timingRule.end));
  const normalizedElapsedMinutes =
    estimatedMinutes > 0 && Number.isFinite(lastRuleEnd) && lastRuleEnd > 0
      ? (elapsedMinutes / estimatedMinutes) * lastRuleEnd
      : elapsedMinutes;
  const rule = timingRules.find(
    (timingRule) =>
      normalizedElapsedMinutes >= timingRule.start &&
      normalizedElapsedMinutes <= timingRule.end,
  );

  if (rule) {
    return rule.status;
  }

  const progress = estimatedMinutes > 0 ? elapsedMinutes / estimatedMinutes : 0;

  if (progress >= 1) return 'completed';
  if (progress >= 0.8) return 'folding';
  if (progress >= 0.45) return 'drying';
  return 'washing';
}

function getNonRegressingCycleStatus(
  currentStatus: LaundryBatch['status'],
  automaticStatus: LaundryBatch['status'],
) {
  const currentIndex = cycleStatusOrder.indexOf(currentStatus);
  const automaticIndex = cycleStatusOrder.indexOf(automaticStatus);

  if (currentIndex === -1) return automaticStatus;
  if (automaticIndex === -1) return currentStatus;

  return cycleStatusOrder[Math.max(currentIndex, automaticIndex)];
}

function getCycleMachine(status: LaundryBatch['status']): string | undefined {
  if (status === 'washing') return 'Washer #1';
  if (status === 'drying') return 'Dryer #3';
  if (status === 'folding') return 'Folding Table A';
  return undefined;
}

function doesInventoryItemMatchBatch(type: LaundryBatch['type'], item: LinenItem) {
  const itemType = String(item.type || '').toLowerCase();
  const itemName = item.name.toLowerCase();

  if (type === 'sheets') {
    return itemType === 'bedding' && !itemName.includes('pillow');
  }

  if (type === 'towels') {
    return itemType === 'towels' || itemType === 'bath' || itemName.includes('towel');
  }

  if (type === 'delicates') {
    return itemName.includes('robe') || itemName.includes('gown') || itemType === 'apparel';
  }

  if (type === 'heavy_duty') {
    return itemName.includes('scrub') || itemName.includes('apron') || itemName.includes('heavy');
  }

  if (type === 'standard') {
    return itemType === 'bedding';
  }

  return itemType === String(type).toLowerCase() || itemName.includes(String(type).toLowerCase());
}

function normalizeLinenMatchText(value: string) {
  return value
    .toLowerCase()
    .replace(/\bx\s*\d+\b/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

function doesInventoryItemMatchRequest(requestItem: string, item: LinenItem) {
  const requested = normalizeLinenMatchText(requestItem);
  const itemName = normalizeLinenMatchText(item.name);

  return Boolean(requested) && (itemName.includes(requested) || requested.includes(itemName));
}

const tabHeadings: Record<TabType, string> = {
  analytics: 'Overview Dashboard',
  requests: 'User Requests',
  'request-history': 'Request History',
  masters: 'Masters',
  complaints: 'Notifications',
  feedback: 'Feedback & Ratings',
  inventory: 'Linen Inventory Audit',
  'collection-history': 'Collected Linen History',
  cycles: 'Active Laundry Cycles',
  'daily-report': 'Daily Clean/Store Report',
};

const supportStaffTabs = new Set<TabType>(['inventory', 'collection-history', 'cycles', 'daily-report']);
const adminTabs = new Set<TabType>([
  'analytics',
  'requests',
  'request-history',
  'masters',
  'complaints',
  'feedback',
]);
const initialTabKey = 'linenInitialTab';

type SessionUser = {
  fullName: string;
  userId: string;
  role: 'admin' | 'support';
};

function getDefaultTabForRole(role: SessionUser['role']): TabType {
  return role === 'support' ? 'inventory' : 'requests';
}

function getAllowedTabForRole(role: SessionUser['role'], tab: string | null): TabType | null {
  if (!tab || !(tab in tabHeadings)) {
    return null;
  }

  const candidate = tab as TabType;
  return role === 'support'
    ? supportStaffTabs.has(candidate)
      ? candidate
      : null
    : adminTabs.has(candidate)
      ? candidate
      : null;
}

function consumeInitialTabForRole(role: SessionUser['role']): TabType {
  const storedTab = sessionStorage.getItem(initialTabKey);
  sessionStorage.removeItem(initialTabKey);
  return getAllowedTabForRole(role, storedTab) || getDefaultTabForRole(role);
}

type LinenRequest = {
  id: number;
  user: string;
  userId?: string | null;
  roomNo: string;
  item: string;
  quantity: number;
  status: 'Pending' | 'Approved' | 'Accepted' | 'Rejected' | 'Completed' | 'Issued' | 'Received';
  priority?: string;
  location?: string | null;
  desiredDate?: string | null;
  notes?: string | null;
  createdAt: string;
};

type MasterAccountRecord = {
  id?: number | string;
  fullName: string;
  email: string;
  phone: string;
  userId: string;
  role: 'user' | 'support';
  createdAt?: string;
};

type MasterLinenRecord = {
  id?: number;
  name: string;
  type: string;
  available: number;
  inUse: number;
  dirty: number;
  total: number;
  parLevel: number;
  createdAt?: string;
};

type MasterAccountDraft = {
  fullName: string;
  email: string;
  phone: string;
  userId: string;
  password: string;
};

type MasterLinenDraft = {
  name: string;
  available: number;
};

type MasterFormType = 'staff' | 'linen' | null;

type Complaint = {
  id: number;
  user: string;
  userId?: string | null;
  roomNo: string;
  item: string;
  quantity: number;
  location?: string | null;
  description: string;
  status: 'Open' | 'In Review' | 'Resolved';
  responseMessage?: string | null;
  respondedAt?: string | null;
  createdAt: string;
};

type Feedback = {
  id: number;
  user: string;
  userId?: string | null;
  rating: number;
  comments?: string | null;
  createdAt: string;
};

type OperationalState = {
  items?: LinenItem[];
  batches?: LaundryBatch[];
  cycleTimingRules?: CycleTimingRule[];
  staff?: StaffMember[];
  logs?: SystemLog[];
  dirtyCollections?: DirtyCollectionRecord[];
  cleaningRecords?: CleaningRecord[];
  storeSubmissions?: StoreSubmissionRecord[];
  requestInventoryAssignments?: number[];
  dirtyCollectionInventoryAssignments?: string[];
};

type StateUpdater<T> = T | ((current: T) => T);
type OperationalStateEvent = {
  key: keyof OperationalState;
  value: unknown;
};

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const LOGIN_URL = import.meta.env.VITE_LOGIN_URL || 'http://localhost:5173';
const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
const requestStatuses: LinenRequest['status'][] = [
  'Accepted',
  'Rejected',
];
const emptyMasterAccountDraft: MasterAccountDraft = {
  fullName: '',
  email: '',
  phone: '',
  userId: '',
  password: '',
};
const emptyMasterLinenDraft: MasterLinenDraft = {
  name: '',
  available: 0,
};
const deliveryReminderPrefix = 'Delivery reminder:';
const deliveryReminderResponse =
  'Your order has been accepted. We apologize for the delay, and our team will deliver it as soon as possible.';

function isIssuedHistoryStatus(status: LinenRequest['status']) {
  return status === 'Accepted' || status === 'Issued' || status === 'Received';
}

function getRecordDay(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value.slice(0, 10);
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatReportDay(day: string) {
  return new Date(`${day}T00:00:00`).toLocaleDateString([], {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

function getRequestItemParts(itemSummary: string, fallbackQuantity: number) {
  const parts = itemSummary
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^(.*?)\s+x(\d+)$/i);

      if (!match) {
        return {
          item: part,
          quantity: fallbackQuantity,
        };
      }

      return {
        item: match[1].trim(),
        quantity: Number(match[2]),
      };
    });

  return parts.length ? parts : [{ item: itemSummary, quantity: fallbackQuantity }];
}
const complaintResponse = 'Sorry for this mistake, my team will help you.';

function isDeliveryReminder(complaint: Complaint) {
  return complaint.description.startsWith(deliveryReminderPrefix);
}

function getComplaintDescription(complaint: Complaint) {
  return isDeliveryReminder(complaint)
    ? complaint.description.replace(deliveryReminderPrefix, '').trim()
    : complaint.description;
}

function getComplaintResponseMessage(complaint: Complaint) {
  return isDeliveryReminder(complaint) ? deliveryReminderResponse : complaintResponse;
}

function getDeliveryAddress(request: LinenRequest) {
  return [request.location, request.roomNo ? `Room ${request.roomNo}` : '']
    .filter(Boolean)
    .join(', ') || 'the requested address';
}

const queueSummaryStatuses: LinenRequest['status'][] = [
  ...requestStatuses,
];
const defaultCycleTimingRules: CycleTimingRule[] = [
  { start: 0, end: 44, status: 'washing' },
  { start: 45, end: 79, status: 'drying' },
  { start: 80, end: 99, status: 'folding' },
  { start: 100, end: 100, status: 'completed' },
];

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
  logoutUrl.searchParams.set('logout', String(Date.now()));
  return logoutUrl.toString();
}

function getSessionUser(): SessionUser | null {
  const portalRoleKey = 'linenPortalRole';
  const scopedKey = (role: SessionUser['role'], key: string) => `linen:${role}:${key}`;
  const readSessionValue = (role: SessionUser['role'], key: string) =>
    sessionStorage.getItem(scopedKey(role, key));
  const writeSessionValue = (role: SessionUser['role'], key: string, value: string) => {
    sessionStorage.setItem(scopedKey(role, key), value);
  };
  const clearSessionValues = () => {
    sessionStorage.removeItem(portalRoleKey);
    (['admin', 'support'] as SessionUser['role'][]).forEach((role) => {
      ['isAuthenticated', 'userRole', 'userId', 'userName'].forEach((key) => {
        sessionStorage.removeItem(scopedKey(role, key));
      });
    });
    ['isAuthenticated', 'userRole', 'userId', 'userName', portalRoleKey].forEach((key) => {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    });
    sessionStorage.removeItem(initialTabKey);
  };
  const params = new URLSearchParams(window.location.search);
  const authenticated = params.get('auth') === 'true';
  const userId = params.get('userId');
  const userRole = params.get('userRole');
  const userName = params.get('userName');
  const shouldShowLoginToast = params.get('loginSuccess') === 'true';
  const allowedRoles = new Set(['admin', 'support']);
  const roleFromUserId = (id: string | null): SessionUser['role'] | null => {
    const normalizedId = (id || '').toUpperCase();
    if (normalizedId.startsWith('SUPPORT')) return 'support';
    if (normalizedId.startsWith('ADMIN')) return 'admin';
    return null;
  };
  const queryRole = allowedRoles.has(userRole || '')
    ? (userRole as SessionUser['role'])
    : null;
  const inferredQueryRole = roleFromUserId(userId);
  const resolvedQueryRole = inferredQueryRole || queryRole;

  if (authenticated && (!userId || !resolvedQueryRole)) {
    clearSessionValues();
    window.history.replaceState(null, '', window.location.pathname);
    return null;
  }

  if (authenticated && userId) {
    const requestedTab = getAllowedTabForRole(resolvedQueryRole, params.get('tab'));
    clearSessionValues();
    sessionStorage.setItem(portalRoleKey, resolvedQueryRole);
    writeSessionValue(resolvedQueryRole, 'isAuthenticated', 'true');
    writeSessionValue(resolvedQueryRole, 'userRole', resolvedQueryRole);
    writeSessionValue(resolvedQueryRole, 'userId', userId);
    writeSessionValue(resolvedQueryRole, 'userName', userName || userId);
    if (shouldShowLoginToast) {
      sessionStorage.setItem('linenLoginSuccessToast', 'Login successful');
    }
    if (requestedTab) {
      sessionStorage.setItem(initialTabKey, requestedTab);
    }
    window.history.replaceState(null, '', window.location.pathname);
  }

  const activeRole = sessionStorage.getItem(portalRoleKey) as SessionUser['role'] | null;
  if (!allowedRoles.has(activeRole || '')) {
    return null;
  }

  const isAuthenticated = readSessionValue(activeRole, 'isAuthenticated') === 'true';
  const storedRole = readSessionValue(activeRole, 'userRole');
  const storedUserId = readSessionValue(activeRole, 'userId');
  const inferredStoredRole = roleFromUserId(storedUserId);
  const resolvedStoredRole = inferredStoredRole ||
    (allowedRoles.has(storedRole || '') ? (storedRole as SessionUser['role']) : null);

  if (!isAuthenticated || !resolvedStoredRole || resolvedStoredRole !== activeRole || !storedUserId) {
    return null;
  }

  if (storedRole !== resolvedStoredRole) {
    writeSessionValue(resolvedStoredRole, 'userRole', resolvedStoredRole);
  }

  return {
    fullName: readSessionValue(resolvedStoredRole, 'userName') || storedUserId,
    userId: storedUserId,
    role: resolvedStoredRole,
  };
}

async function parseApiResponse<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { message?: string };

  if (!response.ok) {
    throw new Error(data.message || 'The server could not complete the request');
  }

  return data;
}

async function loadOperationalState() {
  const response = await fetch(`${API_URL}/api/operations`, {
    cache: 'no-store',
  });

  return parseApiResponse<{ success: boolean; state: OperationalState }>(response);
}

async function saveOperationalState<K extends keyof OperationalState>(
  key: K,
  value: NonNullable<OperationalState[K]>,
) {
  const response = await fetch(`${API_URL}/api/operations/${key}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value }),
  });

  return parseApiResponse<{ success: boolean }>(response);
}

export default function App() {
  const [currentUser] = useState<SessionUser | null>(() => getSessionUser());
  const [loginSuccessToast, setLoginSuccessToast] = useState(() =>
    sessionStorage.getItem('linenLoginSuccessToast') || '',
  );
  const [activeTab, setActiveTab] = useState<TabType>(() =>
    currentUser ? consumeInitialTabForRole(currentUser.role) : 'requests',
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  
  // App-level state
  const [items, setItems] = useState<LinenItem[]>(initialLinenItems);
  const [batches, setBatches] = useState<LaundryBatch[]>(initialBatches);
  const [cycleTimingRules, setCycleTimingRules] = useState<CycleTimingRule[]>(defaultCycleTimingRules);
  const [staff, setStaff] = useState<StaffMember[]>(initialStaff);
  const [logs, setLogs] = useState<SystemLog[]>(initialLogs);
  const [dirtyCollections, setDirtyCollections] = useState<DirtyCollectionRecord[]>([]);
  const [cleaningRecords, setCleaningRecords] = useState<CleaningRecord[]>([]);
  const [storeSubmissions, setStoreSubmissions] = useState<StoreSubmissionRecord[]>([]);
  const [, setRequestInventoryAssignments] = useState<number[]>([]);
  const [, setDirtyCollectionInventoryAssignments] = useState<string[]>([]);
  const [linenRequests, setLinenRequests] = useState<LinenRequest[]>([]);
  const [requestError, setRequestError] = useState('');
  const [updatingRequestId, setUpdatingRequestId] = useState<number | null>(null);
  const [requestIdSearch, setRequestIdSearch] = useState('');
  const [requestHistoryDate, setRequestHistoryDate] = useState('');
  const [showAllRequestHistory, setShowAllRequestHistory] = useState(false);
  const [collectionHistoryDate, setCollectionHistoryDate] = useState('');
  const [collectionHistorySearch, setCollectionHistorySearch] = useState('');
  const [ticketNotification, setTicketNotification] = useState<LinenRequest | null>(null);
  const [deliveryNotification, setDeliveryNotification] = useState<LinenRequest | null>(null);
  const [newRequestCount, setNewRequestCount] = useState(0);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [complaintError, setComplaintError] = useState('');
  const [respondingComplaintId, setRespondingComplaintId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [feedbackError, setFeedbackError] = useState('');
  const [newComplaintCount, setNewComplaintCount] = useState(0);
  const [masterSupportStaff, setMasterSupportStaff] = useState<MasterAccountRecord[]>([]);
  const [masterLinen, setMasterLinen] = useState<MasterLinenRecord[]>([]);
  const [masterStaffDraft, setMasterStaffDraft] = useState<MasterAccountDraft>(emptyMasterAccountDraft);
  const [masterLinenDraft, setMasterLinenDraft] = useState<MasterLinenDraft>(emptyMasterLinenDraft);
  const [masterError, setMasterError] = useState('');
  const [masterMessage, setMasterMessage] = useState('');
  const [savingMaster, setSavingMaster] = useState<'staff' | 'linen' | null>(null);
  const [selectedMasterForm, setSelectedMasterForm] = useState<MasterFormType>(null);
  const [showMasterStaffPassword, setShowMasterStaffPassword] = useState(false);
  const knownRequestIds = useRef<Set<number>>(new Set());
  const knownRequestStatuses = useRef<Map<number, LinenRequest['status']>>(new Map());
  const requestBaselineReady = useRef(false);
  const knownComplaintIds = useRef<Set<number>>(new Set());
  const complaintBaselineReady = useRef(false);
  const knownFeedbackIds = useRef<Set<number>>(new Set());
  const feedbackBaselineReady = useRef(false);
  const itemsRef = useRef<LinenItem[]>(initialLinenItems);
  const requestInventoryAssignmentsRef = useRef<Set<number>>(new Set());
  const dirtyCollectionInventoryAssignmentsRef = useRef<Set<string>>(new Set());
  const operationsLoaded = useRef(false);
  
  // Bug alert box state
  const [showBugExplained, setShowBugExplained] = useState(false);

  useEffect(() => {
    if (!loginSuccessToast) {
      return;
    }

    sessionStorage.removeItem('linenLoginSuccessToast');
    const toastTimer = window.setTimeout(() => {
      setLoginSuccessToast('');
    }, 2600);

    return () => window.clearTimeout(toastTimer);
  }, [loginSuccessToast]);

  useEffect(() => {
    if (!ticketNotification) {
      return;
    }

    const notificationId = ticketNotification.id;
    const timer = window.setTimeout(() => {
      setTicketNotification((currentNotification) =>
        currentNotification?.id === notificationId ? null : currentNotification,
      );
      setNewRequestCount(0);
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [ticketNotification?.id]);

  useEffect(() => {
    if (!deliveryNotification) {
      return;
    }

    const notificationId = deliveryNotification.id;
    const timer = window.setTimeout(() => {
      setDeliveryNotification((currentNotification) =>
        currentNotification?.id === notificationId ? null : currentNotification,
      );
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [deliveryNotification?.id]);

  useEffect(() => {
  if (
    currentUser?.role === 'support' &&
    activeTab !== 'inventory' &&
    activeTab !== 'collection-history' &&
    activeTab !== 'cycles' &&
    activeTab !== 'daily-report'
  ) {
      setActiveTab('inventory');
    }
  if (
    currentUser?.role === 'admin' &&
    (activeTab === 'inventory' ||
      activeTab === 'collection-history' ||
      activeTab === 'cycles' ||
      activeTab === 'daily-report')
  ) {
      setActiveTab('requests');
    }
  }, [activeTab, currentUser]);

  const updateItems = React.useCallback((next: StateUpdater<LinenItem[]>) => {
    setItems((current) => {
      const updated = typeof next === 'function' ? next(current) : next;
      itemsRef.current = updated;
      if (operationsLoaded.current) void saveOperationalState('items', updated);
      return updated;
    });
  }, []);

  const updateBatches = React.useCallback((next: StateUpdater<LaundryBatch[]>) => {
    setBatches((current) => {
      const updated = typeof next === 'function' ? next(current) : next;
      if (operationsLoaded.current) void saveOperationalState('batches', updated);
      return updated;
    });
  }, []);

  const updateStaff = React.useCallback((next: StateUpdater<StaffMember[]>) => {
    setStaff((current) => {
      const updated = typeof next === 'function' ? next(current) : next;
      if (operationsLoaded.current) void saveOperationalState('staff', updated);
      return updated;
    });
  }, []);

  const updateLogs = React.useCallback((next: StateUpdater<SystemLog[]>) => {
    setLogs((current) => {
      const updated = typeof next === 'function' ? next(current) : next;
      if (operationsLoaded.current) void saveOperationalState('logs', updated);
      return updated;
    });
  }, []);

  const updateDirtyCollections = React.useCallback((next: StateUpdater<DirtyCollectionRecord[]>) => {
    setDirtyCollections((current) => {
      const updated = typeof next === 'function' ? next(current) : next;
      return updated;
    });
  }, []);

  const updateCleaningRecords = React.useCallback((next: StateUpdater<CleaningRecord[]>) => {
    setCleaningRecords((current) => {
      const updated = typeof next === 'function' ? next(current) : next;
      if (operationsLoaded.current) void saveOperationalState('cleaningRecords', updated);
      return updated;
    });
  }, []);

  const updateStoreSubmissions = React.useCallback((next: StateUpdater<StoreSubmissionRecord[]>) => {
    setStoreSubmissions((current) => {
      const updated = typeof next === 'function' ? next(current) : next;
      if (operationsLoaded.current) void saveOperationalState('storeSubmissions', updated);
      return updated;
    });
  }, []);

  const updateRequestInventoryAssignments = React.useCallback((next: StateUpdater<number[]>) => {
    setRequestInventoryAssignments((current) => {
      const updated = typeof next === 'function' ? next(current) : next;
      requestInventoryAssignmentsRef.current = new Set(updated);
      if (operationsLoaded.current) void saveOperationalState('requestInventoryAssignments', updated);
      return updated;
    });
  }, []);

  const updateDirtyCollectionInventoryAssignments = React.useCallback((next: StateUpdater<string[]>) => {
    setDirtyCollectionInventoryAssignments((current) => {
      const updated = typeof next === 'function' ? next(current) : next;
      dirtyCollectionInventoryAssignmentsRef.current = new Set(updated);
      if (operationsLoaded.current) void saveOperationalState('dirtyCollectionInventoryAssignments', updated);
      return updated;
    });
  }, []);

  useEffect(() => {
    if (!currentUser) {
      return;
    }

    if (currentUser.role !== 'admin') {
      setTicketNotification(null);
      setDeliveryNotification(null);
      setNewRequestCount(0);
      setNewComplaintCount(0);
    }

    let cancelled = false;

    loadOperationalState()
      .then(({ state }) => {
        if (cancelled) {
          return;
        }

        const loadedItems = Array.isArray(state.items) ? state.items : initialLinenItems;
        itemsRef.current = loadedItems;
        setItems(loadedItems);
        setBatches(Array.isArray(state.batches) ? state.batches : initialBatches);
        setCycleTimingRules(
          Array.isArray(state.cycleTimingRules)
            ? state.cycleTimingRules
            : defaultCycleTimingRules,
        );
        setStaff(Array.isArray(state.staff) ? state.staff : initialStaff);
        setLogs(Array.isArray(state.logs) ? state.logs : initialLogs);
        const loadedDirtyCollections = Array.isArray(state.dirtyCollections) ? state.dirtyCollections : [];
        setDirtyCollections(loadedDirtyCollections);
        setCleaningRecords(Array.isArray(state.cleaningRecords) ? state.cleaningRecords : []);
        setStoreSubmissions(Array.isArray(state.storeSubmissions) ? state.storeSubmissions : []);
        const loadedRequestInventoryAssignments = Array.isArray(state.requestInventoryAssignments)
          ? state.requestInventoryAssignments
          : [];
        const loadedDirtyCollectionInventoryAssignments = Array.isArray(state.dirtyCollectionInventoryAssignments)
          ? state.dirtyCollectionInventoryAssignments
          : [];
        requestInventoryAssignmentsRef.current = new Set(loadedRequestInventoryAssignments);
        dirtyCollectionInventoryAssignmentsRef.current = new Set(loadedDirtyCollectionInventoryAssignments);
        setRequestInventoryAssignments(loadedRequestInventoryAssignments);
        setDirtyCollectionInventoryAssignments(loadedDirtyCollectionInventoryAssignments);
        operationsLoaded.current = true;

        if (!state.items) void saveOperationalState('items', initialLinenItems);
        if (!state.batches) void saveOperationalState('batches', initialBatches);
        if (!state.cycleTimingRules) {
          void saveOperationalState('cycleTimingRules', defaultCycleTimingRules);
        }
        if (!state.staff) void saveOperationalState('staff', initialStaff);
        if (!state.logs) void saveOperationalState('logs', initialLogs);
        if (!state.dirtyCollections) void saveOperationalState('dirtyCollections', []);
        if (!state.cleaningRecords) void saveOperationalState('cleaningRecords', []);
        if (!state.storeSubmissions) void saveOperationalState('storeSubmissions', []);
        if (!state.requestInventoryAssignments) {
          void saveOperationalState('requestInventoryAssignments', []);
        }
        if (!state.dirtyCollectionInventoryAssignments) {
          void saveOperationalState('dirtyCollectionInventoryAssignments', []);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setRequestError(
            error instanceof Error
              ? error.message
              : 'Could not load operational API state',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) {
      return;
    }

    const refreshOperationalState = async () => {
      try {
        const response = await fetch(`${API_URL}/api/operations`, {
          cache: 'no-store',
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Could not load operational API state');
        }

        const state = (data.state || {}) as Partial<OperationalState>;

        if (Array.isArray(state.items)) {
          itemsRef.current = state.items;
          setItems(state.items);
        }

        if (Array.isArray(state.batches)) {
          setBatches(state.batches);
        }

        if (Array.isArray(state.cycleTimingRules)) {
          setCycleTimingRules(state.cycleTimingRules);
        }

        if (Array.isArray(state.staff)) {
          setStaff(state.staff);
        }

        if (Array.isArray(state.logs)) {
          setLogs(state.logs);
        }

        if (Array.isArray(state.dirtyCollections)) {
          setDirtyCollections(state.dirtyCollections);
        }

        if (Array.isArray(state.cleaningRecords)) {
          setCleaningRecords(state.cleaningRecords);
        }

        if (Array.isArray(state.storeSubmissions)) {
          setStoreSubmissions(state.storeSubmissions);
        }

        if (Array.isArray(state.requestInventoryAssignments)) {
          requestInventoryAssignmentsRef.current = new Set(state.requestInventoryAssignments);
          setRequestInventoryAssignments(state.requestInventoryAssignments);
        }

        if (Array.isArray(state.dirtyCollectionInventoryAssignments)) {
          dirtyCollectionInventoryAssignmentsRef.current = new Set(state.dirtyCollectionInventoryAssignments);
          setDirtyCollectionInventoryAssignments(state.dirtyCollectionInventoryAssignments);
        }
      } catch (error) {
        if (currentUser.role === 'admin') {
          setRequestError(
            error instanceof Error
              ? error.message
              : 'Could not refresh operational API state',
          );
        }
      }
    };

    void refreshOperationalState();

    const timer = window.setInterval(() => {
      void refreshOperationalState();
    }, 10000);

    return () => {
      window.clearInterval(timer);
    };
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) {
      window.location.replace(getLocalFriendlyUrl(LOGIN_URL));
    }
  }, [currentUser]);

  useEffect(() => {
    document.title = currentUser?.role === 'support' ? 'Support Staff Linen' : 'Admin Linen';
  }, [currentUser]);

  useEffect(() => {
    const closeProfileMenu = (event: MouseEvent) => {
      if (!profileMenuRef.current) return;
      if (!(event.target instanceof Node)) return;
      if (profileMenuRef.current.contains(event.target)) return;
      setProfileOpen(false);
    };

    document.addEventListener('click', closeProfileMenu);
    return () => document.removeEventListener('click', closeProfileMenu);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const updateCycleProgress = () => {
      const now = Date.now();

      updateBatches((currentBatches) =>
        currentBatches.map((batch) => {
          if (batch.status === 'completed') {
            return batch;
          }

          const startedAt = batch.startedAt
            ? new Date(batch.startedAt).getTime()
            : now;
          const elapsedMinutes = Math.min(
            batch.estimatedMinutes,
            Math.max(batch.elapsedMinutes, Math.floor((now - startedAt) / 60000)),
          );
          const automaticStatus = getAutomaticCycleStatus(
            elapsedMinutes,
            batch.estimatedMinutes,
            cycleTimingRules,
          );
          const status = getNonRegressingCycleStatus(batch.status, automaticStatus);
          const machineId =
            status === batch.status
              ? batch.machineId || getCycleMachine(status)
              : getCycleMachine(status);

          return {
            ...batch,
            elapsedMinutes,
            status,
            machineId,
          };
        }),
      );
    };

    updateCycleProgress();
    const progressTimer = window.setInterval(updateCycleProgress, 60000);
    return () => window.clearInterval(progressTimer);
  }, [cycleTimingRules, currentUser, updateBatches]);

  const announceNewRequest = (newRequest: LinenRequest) => {
    if (currentUser?.role !== 'admin') {
      return;
    }

    setTicketNotification(newRequest);
    setNewRequestCount((count) => count + 1);

    try {
      const audioContext = new AudioContext();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(0.12, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        audioContext.currentTime + 0.35,
      );
      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.35);
    } catch {
      // The visual alert still works when browser audio is blocked.
    }

    if (
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      new Notification('New linen request', {
        body: `${newRequest.user}, Room ${newRequest.roomNo}: ${newRequest.item}`,
      });
    }
  };

  const announceDeliveryReceived = (request: LinenRequest) => {
    if (currentUser?.role !== 'admin') {
      return;
    }

    setDeliveryNotification(request);

    if (
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      new Notification('Linen delivered', {
        body: `${request.item} was delivered to ${getDeliveryAddress(request)}.`,
      });
    }
  };

  const announceNewComplaint = (newComplaint: Complaint) => {
    if (currentUser?.role !== 'admin') {
      return;
    }

    setNewComplaintCount((count) => {
      const nextCount = count + 1;

      if (
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        new Notification('New linen notification', {
          body: `${nextCount} new notification${nextCount === 1 ? '' : 's'} received`,
        });
      }

      return nextCount;
    });
  };

  const loadLinenRequests = async () => {
    if (!currentUser) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/linen`, {
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Could not load linen requests');
      }

      const incomingRequests = data as LinenRequest[];
      assignDeliveredRequestsToInventory(incomingRequests);
      if (requestBaselineReady.current) {
        const newRequest = incomingRequests.find(
          (request) => !knownRequestIds.current.has(request.id),
        );
        const newlyReceivedRequest = incomingRequests.find((request) => {
          const previousStatus = knownRequestStatuses.current.get(request.id);
          return (
            previousStatus !== undefined &&
            previousStatus !== 'Received' &&
            request.status === 'Received'
          );
        });

        if (newRequest) {
          announceNewRequest(newRequest);
        }

        if (newlyReceivedRequest) {
          announceDeliveryReceived(newlyReceivedRequest);
        }
      }

      setLinenRequests(incomingRequests);
      knownRequestIds.current = new Set(
        incomingRequests.map((request) => request.id),
      );
      knownRequestStatuses.current = new Map(
        incomingRequests.map((request) => [request.id, request.status]),
      );
      requestBaselineReady.current = true;
      setRequestError('');
    } catch (error) {
      setRequestError(
        error instanceof Error ? error.message : 'Could not load linen requests',
      );
    }
  };

  const loadComplaints = async () => {
    if (!currentUser) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/complaints`, {
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Could not load notifications');
      }

      const incomingComplaints = data as Complaint[];
      if (complaintBaselineReady.current) {
        const newComplaint = incomingComplaints.find(
          (complaint) => !knownComplaintIds.current.has(complaint.id),
        );

        if (newComplaint) {
          announceNewComplaint(newComplaint);
        }
      }

      setComplaints(incomingComplaints);
      knownComplaintIds.current = new Set(
        incomingComplaints.map((complaint) => complaint.id),
      );
      complaintBaselineReady.current = true;
      setComplaintError('');
    } catch (error) {
      setComplaintError(
        error instanceof Error ? error.message : 'Could not load notifications',
      );
    }
  };

  const loadFeedback = async () => {
    if (!currentUser) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/feedback`, {
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Could not load feedback');
      }

      const incomingFeedback = data as Feedback[];
      setFeedback(incomingFeedback);
      knownFeedbackIds.current = new Set(
        incomingFeedback.map((feedbackItem) => feedbackItem.id),
      );
      feedbackBaselineReady.current = true;
      setFeedbackError('');
    } catch (error) {
      setFeedbackError(
        error instanceof Error ? error.message : 'Could not load feedback',
      );
    }
  };

  const masterHeaders = () => ({
    'Content-Type': 'application/json',
    'x-user-role': currentUser?.role || '',
    'x-user-id': currentUser?.userId || '',
  });

  const loadMasters = async () => {
    if (currentUser?.role !== 'admin') {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/masters`, {
        cache: 'no-store',
        headers: masterHeaders(),
      });
      const data = await parseApiResponse<{
        success: boolean;
        supportStaff: MasterAccountRecord[];
        linen: MasterLinenRecord[];
      }>(response);

      setMasterSupportStaff(Array.isArray(data.supportStaff) ? data.supportStaff : []);
      setMasterLinen(Array.isArray(data.linen) ? data.linen : []);
      setMasterError('');
    } catch (error) {
      setMasterError(error instanceof Error ? error.message : 'Could not load master data');
    }
  };

  const saveMasterAccount = async (
    kind: 'staff',
    draft: MasterAccountDraft,
  ) => {
    setSavingMaster(kind);
    setMasterError('');
    setMasterMessage('');

    try {
      const response = await fetch(
        `${API_URL}/api/masters/support-staff`,
        {
          method: 'POST',
          headers: masterHeaders(),
          body: JSON.stringify(draft),
        },
      );
      const data = await parseApiResponse<{ success: boolean; message: string }>(response);

      setMasterMessage(data.message || 'Credentials created.');
      setMasterStaffDraft(emptyMasterAccountDraft);
      await loadMasters();
    } catch (error) {
      setMasterError(error instanceof Error ? error.message : 'Could not save master account');
    } finally {
      setSavingMaster(null);
    }
  };

  const saveMasterLinen = async () => {
    setSavingMaster('linen');
    setMasterError('');
    setMasterMessage('');

    try {
      const response = await fetch(`${API_URL}/api/masters/linen`, {
        method: 'POST',
        headers: masterHeaders(),
        body: JSON.stringify({
          name: masterLinenDraft.name,
          type: 'store',
          available: masterLinenDraft.available,
          inUse: 0,
          dirty: 0,
          parLevel: masterLinenDraft.available,
        }),
      });
      const data = await parseApiResponse<{
        success: boolean;
        message: string;
        linen: MasterLinenRecord;
      }>(response);

      setMasterMessage(data.message || 'Linen master item created.');
      setMasterLinenDraft(emptyMasterLinenDraft);
      if (data.linen) {
        updateItems((currentItems) => {
          const alreadyExists = currentItems.some(
            (item) => normalizeLinenMatchText(item.name) === normalizeLinenMatchText(data.linen.name),
          );
          if (alreadyExists) return currentItems;

          return [
            ...currentItems,
            {
              id: `master-${data.linen.id || Date.now()}`,
              name: data.linen.name,
              type: data.linen.type,
              available: Number(data.linen.available || 0),
              inUse: Number(data.linen.inUse || 0),
              dirty: Number(data.linen.dirty || 0),
              total: Number(data.linen.total || 0),
              parLevel: Number(data.linen.parLevel || 0),
            },
          ];
        });
      }
      await loadMasters();
    } catch (error) {
      setMasterError(error instanceof Error ? error.message : 'Could not save linen master');
    } finally {
      setSavingMaster(null);
    }
  };

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'admin') {
      setTicketNotification(null);
      setDeliveryNotification(null);
      setNewRequestCount(0);
      setNewComplaintCount(0);
      return;
    }

    void loadLinenRequests();
    const fallbackTimer = window.setInterval(
      () => void loadLinenRequests(),
      3000,
    );

    const refreshWhenVisible = () => {
      if (!document.hidden) {
        void loadLinenRequests();
      }
    };

    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      window.clearInterval(fallbackTimer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [currentUser]);

  useEffect(() => {
    if (currentUser?.role === 'admin') {
      void loadMasters();
    }
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'admin') {
      return;
    }

    void loadComplaints();
    const fallbackTimer = window.setInterval(
      () => void loadComplaints(),
      3000,
    );

    const refreshWhenVisible = () => {
      if (!document.hidden) {
        void loadComplaints();
      }
    };

    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      window.clearInterval(fallbackTimer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'admin') {
      return;
    }

    void loadFeedback();
    const fallbackTimer = window.setInterval(
      () => void loadFeedback(),
      30000,
    );

    const refreshWhenVisible = () => {
      if (!document.hidden) {
        void loadFeedback();
      }
    };

    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      window.clearInterval(fallbackTimer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [currentUser]);

  const handleLogout = () => {
    const portalRoleKey = 'linenPortalRole';
    const scopedKey = (role: SessionUser['role'], key: string) => `linen:${role}:${key}`;
    sessionStorage.removeItem(portalRoleKey);
    (['admin', 'support'] as SessionUser['role'][]).forEach((role) => {
      ['isAuthenticated', 'userRole', 'userId', 'userName'].forEach((key) => {
        sessionStorage.removeItem(scopedKey(role, key));
      });
    });
    ['isAuthenticated', 'userRole', 'userId', 'userName', portalRoleKey].forEach((key) => {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    });
    // Replace the protected page so the browser cannot return to stale portal state.
    window.location.replace(getLogoutUrl());
  };

  const updateLinenRequest = async (
    requestId: number,
    status: LinenRequest['status'],
  ) => {
    setUpdatingRequestId(requestId);
    setRequestError('');
    try {
      const response = await fetch(
        `${API_URL}/api/linen/${requestId}/status`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Could not update request');
      }
      setLinenRequests((current) =>
        current.map((request) =>
          request.id === requestId ? data.request : request,
        ),
      );
      assignDeliveredRequestsToInventory([data.request]);
    } catch (error) {
      setRequestError(
        error instanceof Error ? error.message : 'Could not update request',
      );
    } finally {
      setUpdatingRequestId(null);
    }
  };

  const sendComplaintResponse = async (complaint: Complaint) => {
    setRespondingComplaintId(complaint.id);
    setComplaintError('');

    try {
      const response = await fetch(
        `${API_URL}/api/complaints/${complaint.id}/response`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            responseMessage: getComplaintResponseMessage(complaint),
          }),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Could not send message to user');
      }

      setComplaints((current) =>
        current.map((complaint) =>
          complaint.id === data.complaint.id ? data.complaint : complaint,
        ),
      );
    } catch (error) {
      setComplaintError(
        error instanceof Error ? error.message : 'Could not send message to user',
      );
    } finally {
      setRespondingComplaintId(null);
    }
  };

  const istTime = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  }).format(currentTime);
  const isSupportStaff = currentUser?.role === 'support';
  const adminDisplayName = currentUser?.fullName || (isSupportStaff ? 'Support Staff' : 'Admin');
  const profileRoleLabel = isSupportStaff ? 'Support Staff' : 'Admin';
  const shellBrandLabel = isSupportStaff ? 'LinenFlow Support Staff' : 'LinenFlow Command Center';
  const profileButtonLabel = isSupportStaff ? 'Support staff profile' : 'Admin profile';
  const storeLinenRows = Array.from(
    [
      ...items.map((item) => ({
        id: item.id,
        name: item.name,
        available: Number(item.available || 0),
        inUse: Number(item.inUse || 0),
        dirty: Number(item.dirty || 0),
        total: Number(item.total || 0),
        parLevel: Number(item.parLevel || 0),
      })),
      ...masterLinen.map((row) => ({
        id: `master-${row.id || row.name}`,
        name: row.name,
        available: Number(row.available || 0),
        inUse: Number(row.inUse || 0),
        dirty: Number(row.dirty || 0),
        total: Number(row.total || 0),
        parLevel: Number(row.parLevel || 0),
      })),
    ].reduce(
      (summary, row) => {
        const key = normalizeLinenMatchText(row.name);
        if (key && !summary.has(key)) {
          summary.set(key, row);
        }
        return summary;
      },
      new Map<string, {
        id: string | number;
        name: string;
        available: number;
        inUse: number;
        dirty: number;
        total: number;
        parLevel: number;
      }>(),
    ).values(),
  ).sort((first, second) => first.name.localeCompare(second.name));
  const normalizedRequestIdSearch = requestIdSearch.trim().replace(/^#/, '');
  const visibleLinenRequests = normalizedRequestIdSearch
    ? linenRequests.filter((request) =>
        String(request.id).includes(normalizedRequestIdSearch),
      )
    : linenRequests;
  const requestHistoryRows = requestHistoryDate
    ? linenRequests.filter((request) => getRecordDay(request.createdAt) === requestHistoryDate)
    : linenRequests;
  const requestHistoryPreviewLimit = 5;
  const visibleRequestHistoryRows = showAllRequestHistory
    ? requestHistoryRows
    : requestHistoryRows.slice(0, requestHistoryPreviewLimit);
  const requestHistoryTotalQuantity = requestHistoryRows.reduce(
    (sum, request) => sum + Number(request.quantity || 0),
    0,
  );
  const requestHistoryIssuedQuantity = requestHistoryRows
    .filter((request) => isIssuedHistoryStatus(request.status))
    .reduce((sum, request) => sum + Number(request.quantity || 0), 0);
  const requestHistorySentRows = requestHistoryRows.filter((request) =>
    isIssuedHistoryStatus(request.status),
  );
  const requestHistorySentItemRows = Object.entries(
    requestHistorySentRows.reduce<Record<string, number>>((summary, request) => {
      getRequestItemParts(request.item, Number(request.quantity || 0)).forEach((itemPart) => {
        summary[itemPart.item] = (summary[itemPart.item] || 0) + itemPart.quantity;
      });
      return summary;
    }, {}),
  )
    .map(([item, quantity]) => ({ item, quantity }))
    .sort((first, second) => second.quantity - first.quantity);
  const requestHistorySentUserRows = Object.entries(
    requestHistorySentRows.reduce<Record<string, number>>((summary, request) => {
      summary[request.user] = (summary[request.user] || 0) + Number(request.quantity || 0);
      return summary;
    }, {}),
  )
    .map(([user, quantity]) => ({ user, quantity }))
    .sort((first, second) => second.quantity - first.quantity);
  const requestHistorySentUserCount = requestHistorySentUserRows.length;
  const normalizedCollectionHistorySearch = collectionHistorySearch.trim().toLowerCase();
  const collectionHistoryRows = [...dirtyCollections]
    .filter((record) =>
      collectionHistoryDate ? getRecordDay(record.collectedAt) === collectionHistoryDate : true,
    )
    .filter((record) => {
      if (!normalizedCollectionHistorySearch) {
        return true;
      }

      return [
        record.itemType,
        record.department,
        record.collectedBy,
        record.supportStaffId || '',
        record.userId || '',
        record.source || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedCollectionHistorySearch);
    })
    .sort(
      (first, second) =>
        new Date(second.collectedAt).getTime() - new Date(first.collectedAt).getTime(),
    );
  const collectionHistoryTotalQuantity = collectionHistoryRows.reduce(
    (sum, record) => sum + Number(record.quantity || 0),
    0,
  );
  const collectionHistoryItemCount = new Set(
    collectionHistoryRows.map((record) => normalizeLinenMatchText(record.itemType)),
  ).size;
  const dailyCleanStoreSummary = Array.from(
    [...cleaningRecords, ...storeSubmissions].reduce(
      (summary, record) => {
        const day = getRecordDay('cleanedAt' in record ? record.cleanedAt : record.submittedAt);
        const current = summary.get(day) || { day, cleaned: 0, submitted: 0 };

        if ('cleanedAt' in record) {
          current.cleaned += Number(record.quantity || 0);
        } else {
          current.submitted += Number(record.quantity || 0);
        }

        summary.set(day, current);
        return summary;
      },
      new Map<string, { day: string; cleaned: number; submitted: number }>(),
    ).values(),
  );
  const dailyCleanStoreRows = dailyCleanStoreSummary
    .sort((a, b) => a.day.localeCompare(b.day))
    .reduce<Array<{ day: string; cleaned: number; submitted: number; readyBalance: number }>>(
      (rows, row) => {
        const previousBalance = rows.at(-1)?.readyBalance || 0;

        rows.push({
          ...row,
          readyBalance: Math.max(previousBalance + row.cleaned - row.submitted, 0),
        });

        return rows;
      },
      [],
    )
    .sort((a, b) => b.day.localeCompare(a.day));
  const totalStoreSubmittedLinen = storeSubmissions.reduce(
    (sum, record) => sum + Number(record.quantity || 0),
    0,
  );
  const storeSubmissionHistoryRows = [...storeSubmissions].sort(
    (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
  );
  const cleanReadyLinen = batches
    .filter((batch) => batch.status === 'completed')
    .reduce((sum, batch) => sum + Math.max(Number(batch.itemCount ?? batch.weight ?? 0), 0), 0);

  // Telemetry logs custom appender
  const addLog = (message: string, type: 'info' | 'warning' | 'success' | 'critical', actor: string) => {
    const newLog: SystemLog = {
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      type,
      message,
      actor
    };
    updateLogs(prev => [newLog, ...prev]);
  };

  const reportLaundryDelayToAdmin = async (
    batch: LaundryBatch,
    reason: string,
    delayMinutes: number,
  ) => {
    const supportName = currentUser?.fullName || batch.assignedTo || 'Support Staff';
    const supportId = currentUser?.userId || '';
    const quantity = Math.max(Number(batch.itemCount ?? batch.weight ?? 1), 1);
    const cleanReason = reason.trim() || 'Delay reported';
    const cleanDelayMinutes = Math.max(Number(delayMinutes || batch.delayMinutes || 0), 1);

    try {
      const response = await fetch(`${API_URL}/api/complaints`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: supportName,
          userId: supportId,
          roomNo: batch.id,
          item: String(batch.type || 'Laundry batch'),
          quantity,
          location: batch.machineId || batch.status,
          description: `Laundry delay reported by support staff. Batch ${batch.id} is delayed in ${batch.status.toUpperCase()} for ${cleanDelayMinutes} minutes. Reason: ${cleanReason}`,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Could not send delay reason to admin');
      }

      if (data.complaint) {
        setComplaints((current) => {
          const nextComplaint = data.complaint as Complaint;
          const withoutDuplicate = current.filter((complaint) => complaint.id !== nextComplaint.id);
          return [nextComplaint, ...withoutDuplicate];
        });
        knownComplaintIds.current.add(data.complaint.id);
        if (currentUser?.role === 'admin') {
          announceNewComplaint(data.complaint as Complaint);
        }
      }
      setComplaintError('');
      addLog(`Delay reason for ${batch.id} sent to admin notifications.`, 'success', supportName);
      void loadComplaints();
    } catch (error) {
      setComplaintError(error instanceof Error ? error.message : 'Could not send delay reason to admin');
      addLog(
        error instanceof Error ? error.message : 'Could not send delay reason to admin',
        'warning',
        supportName,
      );
    }
  };

  const assignDeliveredRequestsToInventory = (requests: LinenRequest[]) => {
    if (!operationsLoaded.current || requests.length === 0) {
      return;
    }

    const deliveredStatuses = new Set<LinenRequest['status']>(['Accepted', 'Issued', 'Received']);
    const assignedRequestIds = requestInventoryAssignmentsRef.current;
    const assignmentPlans = requests
      .filter((request) => deliveredStatuses.has(request.status) && !assignedRequestIds.has(request.id))
      .flatMap((request) =>
        getRequestItemParts(request.item, Number(request.quantity || 0))
          .map((itemPart) => {
            const matchedItem = itemsRef.current.find((item) =>
              doesInventoryItemMatchRequest(itemPart.item, item),
            );

            return matchedItem
              ? {
                  request,
                  itemName: itemPart.item,
                  itemId: matchedItem.id,
                  quantity: Math.max(Number(itemPart.quantity || 0), 0),
                }
              : null;
          })
          .filter(
            (
              plan,
            ): plan is {
              request: LinenRequest;
              itemName: string;
              itemId: string;
              quantity: number;
            } => Boolean(plan) && plan.quantity > 0,
          ),
      );

    if (assignmentPlans.length === 0) {
      return;
    }

    updateItems((currentItems) =>
      currentItems.map((item) => {
        const deliveredQuantity = assignmentPlans
          .filter((plan) => plan.itemId === item.id)
          .reduce((sum, plan) => sum + plan.quantity, 0);

        if (deliveredQuantity <= 0) {
          return item;
        }

        const available = Math.max(Number(item.available || 0), 0);
        const nextAvailable = Math.max(available - deliveredQuantity, 0);
        const nextInUse = Math.max(Number(item.inUse || 0), 0) + deliveredQuantity;

        return {
          ...item,
          available: nextAvailable,
          inUse: nextInUse,
        };
      }),
    );

    const nextAssignmentIds = Array.from(
      new Set([...requestInventoryAssignmentsRef.current, ...assignmentPlans.map((plan) => plan.request.id)]),
    );
    requestInventoryAssignmentsRef.current = new Set(nextAssignmentIds);
    updateRequestInventoryAssignments(nextAssignmentIds);

    assignmentPlans.forEach((plan) => {
      addLog(
        `Accepted request #${plan.request.id} deducted ${plan.quantity} ${plan.itemName} from linen stock.`,
        'success',
        'Request Sync',
      );
    });
  };

  const applyDirtyCollectionsToInventory = React.useCallback((records: DirtyCollectionRecord[]) => {
    if (!operationsLoaded.current || records.length === 0) {
      return;
    }

    const unappliedRecords = records.filter(
      (record) => record.id && !dirtyCollectionInventoryAssignmentsRef.current.has(String(record.id)),
    );

    if (unappliedRecords.length === 0) {
      return;
    }

    const collectedQuantityByItem = new Map<string, number>();
    unappliedRecords.forEach((record) => {
      collectedQuantityByItem.set(
        record.itemType,
        (collectedQuantityByItem.get(record.itemType) || 0) + Number(record.quantity || 0),
      );
    });

    updateItems((currentItems) =>
      currentItems.map((item) => {
        const collectedQuantity =
          collectedQuantityByItem.get(item.name) ||
          Array.from(collectedQuantityByItem.entries()).find(([itemType]) =>
            doesInventoryItemMatchRequest(itemType, item),
          )?.[1] ||
          0;

        if (collectedQuantity <= 0) {
          return item;
        }

        const inUseReduction = Math.min(item.inUse || 0, collectedQuantity);
        const availableReduction = Math.min(
          item.available || 0,
          collectedQuantity - inUseReduction,
        );
        const nextAvailable = (item.available || 0) - availableReduction;
        const nextInUse = (item.inUse || 0) - inUseReduction;
        const nextDirty = (item.dirty || 0) + collectedQuantity;

        return {
          ...item,
          available: nextAvailable,
          inUse: nextInUse,
          dirty: nextDirty,
          total: Math.max(item.total || 0, nextAvailable + nextInUse + nextDirty),
        };
      }),
    );

    const nextAssignmentIds = Array.from(
      new Set([
        ...dirtyCollectionInventoryAssignmentsRef.current,
        ...unappliedRecords.map((record) => String(record.id)),
      ]),
    );
    dirtyCollectionInventoryAssignmentsRef.current = new Set(nextAssignmentIds);
    updateDirtyCollectionInventoryAssignments(nextAssignmentIds);
  }, [updateDirtyCollectionInventoryAssignments, updateItems]);

  useEffect(() => {
    if (!operationsLoaded.current || dirtyCollections.length === 0) {
      return;
    }

    applyDirtyCollectionsToInventory(dirtyCollections);
  }, [applyDirtyCollectionsToInventory, dirtyCollections]);

  const handleDirtyCollectionSubmit = async (records: DirtyCollectionRecord[]) => {
    const response = await fetch(`${API_URL}/api/dirty-collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records }),
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Could not save dirty collection data');
    }

    const savedRecords = Array.isArray(data.records)
      ? (data.records as DirtyCollectionRecord[])
      : records;

    updateDirtyCollections((currentRecords) => [...savedRecords, ...currentRecords]);
    applyDirtyCollectionsToInventory(savedRecords);
  };

  const clearLogs = () => {
    updateLogs([]);
  };

  const handleDispatchBatch = (batch: LaundryBatch) => {
    const requestedCount = Math.max(1, Math.floor(Number(batch.itemCount ?? batch.weight) || 0));
    let remaining = requestedCount;
    const allocations: NonNullable<LaundryBatch['inventoryAllocations']> = [];

    const updatedItems = items.map(item => {
      if (remaining <= 0 || !doesInventoryItemMatchBatch(batch.type, item)) {
        return item;
      }

      const quantity = Math.min(item.dirty, remaining);
      if (quantity <= 0) {
        return item;
      }

      remaining -= quantity;
      allocations.push({
        itemId: item.id,
        itemName: item.name,
        quantity,
      });

      return {
        ...item,
        dirty: item.dirty - quantity,
      };
    });

    const dispatchedCount = allocations.reduce((total, allocation) => total + allocation.quantity, 0);

    if (dispatchedCount <= 0) {
      addLog(`Could not dispatch ${batch.type} batch: no matching dirty items are available.`, 'warning', 'Shift Lead');
      return false;
    }

    updateItems(updatedItems);
    updateBatches(prev => [
      ...prev,
      {
        ...batch,
        itemCount: dispatchedCount,
        weight: dispatchedCount,
        inventoryDeducted: true,
        inventoryAllocations: allocations,
      },
    ]);

    if (dispatchedCount < requestedCount) {
      addLog(
        `Requested ${requestedCount} ${batch.type} items, but only ${dispatchedCount} dirty matching items were available for washing.`,
        'warning',
        'Inventory API',
      );
    }

    addLog(
      `Moved ${dispatchedCount} dirty ${batch.type} items into wash batch ${batch.id}. Dirty inventory reduced immediately.`,
      'info',
      'Inventory API',
    );

    return true;
  };

  const handleSubmitCleanItemToStore = (itemId: string, requestedQuantity: number) => {
    const targetItem = itemsRef.current.find((item) => item.id === itemId);
    if (!targetItem) {
      addLog('Could not submit clean linen to store: selected item was not found.', 'warning', 'Storage API');
      return;
    }

    const cleanedQuantity = cleaningRecords
      .filter((record) => doesInventoryItemMatchRequest(record.itemType, targetItem))
      .reduce((sum, record) => sum + Number(record.quantity || 0), 0);
    const submittedQuantity = storeSubmissions
      .filter((record) => doesInventoryItemMatchRequest(record.itemType, targetItem))
      .reduce((sum, record) => sum + Number(record.quantity || 0), 0);
    const readyQuantity = Math.max(cleanedQuantity - submittedQuantity, 0);
    const quantity = Math.min(Math.max(Number(requestedQuantity || 0), 0), readyQuantity);

    if (quantity <= 0) {
      addLog(`No cleaned ${targetItem.name} linen is ready to submit to store.`, 'warning', 'Storage API');
      return;
    }

    const submittedAt = new Date().toISOString();
    updateStoreSubmissions((currentRecords) => [
      {
        id: `${Date.now()}-${targetItem.id}-manual-store-${Math.random().toString(36).slice(2)}`,
        batchId: `manual-${targetItem.id}`,
        itemType: targetItem.name,
        submittedBy: adminDisplayName,
        quantity,
        submittedAt,
      },
      ...currentRecords,
    ]);

    updateItems((currentItems) =>
      currentItems.map((item) =>
        item.id === targetItem.id
          ? {
              ...item,
              available: item.available + quantity,
              total: Math.max(Number(item.total || 0), 0) + quantity,
            }
          : item,
      ),
    );

    addLog(`Submitted ${quantity} clean ${targetItem.name} linen to store.`, 'success', adminDisplayName);
  };

  // Re-stock finished batch into inventory
  const handleRestockBatch = (batchId: string) => {
    const targetBatch = batches.find(b => b.id === batchId);
    if (!targetBatch) return;
    const submittedAt = new Date().toISOString();

    const storeAllocations = targetBatch.inventoryAllocations?.length
      ? targetBatch.inventoryAllocations
      : [
          {
            itemId: targetBatch.id,
            itemName: String(targetBatch.type),
            quantity: Number(targetBatch.itemCount ?? targetBatch.weight ?? 0),
          },
        ];

    updateStoreSubmissions((currentRecords) => [
      ...storeAllocations
        .filter((allocation) => allocation.quantity > 0)
        .map((allocation) => ({
          id: `${Date.now()}-${targetBatch.id}-${allocation.itemId}-store-${Math.random().toString(36).slice(2)}`,
          batchId: targetBatch.id,
          itemType: allocation.itemName,
          submittedBy: targetBatch.assignedTo || 'Support Staff',
          quantity: allocation.quantity,
          submittedAt,
        })),
      ...currentRecords,
    ]);

    // Remove from active batches list
    updateBatches(prev => prev.filter(b => b.id !== batchId));

    updateItems(prevItems => {
      const allocations = targetBatch.inventoryAllocations || [];
      const legacyCount =
        targetBatch.itemCount ??
        Math.round(targetBatch.weight / (targetBatch.type === 'sheets' ? 1.5 : 1.2));
      let remainingLegacyCount = Math.max(0, legacyCount);

      return prevItems.map(item => {
        const allocatedPieces =
          allocations.find(allocation => allocation.itemId === item.id)?.quantity ?? 0;
        let pieces = allocatedPieces;

        if (pieces <= 0 && allocations.length === 0 && remainingLegacyCount > 0 && doesInventoryItemMatchBatch(targetBatch.type, item)) {
          pieces = remainingLegacyCount;
          remainingLegacyCount = 0;
        }

        if (pieces > 0) {
          const updatedDirty = targetBatch.inventoryDeducted
            ? item.dirty
            : Math.max(item.dirty - pieces, 0);

          addLog(
            `Replenished +${pieces} clean pieces of ${item.name} from completed ${targetBatch.type} batch ${batchId}.`,
            'success',
            'Storage API'
          );

          return {
            ...item,
            available: item.available + pieces,
            dirty: updatedDirty
          };
        }

        return item;
      });
    });

    // Increment completed counts on who processed it
    updateStaff(prevStaff => {
      return prevStaff.map(s => {
        if (s.name === targetBatch.assignedTo) {
          return {
            ...s,
            completedToday: s.completedToday + 1,
            efficiency: Math.min(s.efficiency + 1, 100)
          };
        }
        return s;
      });
    });

    addLog(`Batch ${batchId} offboarded and liquidated successfully.`, 'info', 'Supervisor');
  };

  if (!currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-center text-sm font-medium text-zinc-300">
        Redirecting to login...
      </div>
    );
  }

  return (
    <div className="admin-fixed-menu-page light-theme min-h-screen bg-white text-zinc-900 font-sans selection:bg-white selection:text-zinc-900">
      {loginSuccessToast && (
        <div
          className="fixed right-4 top-4 z-[100] rounded-lg border border-emerald-200 bg-emerald-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-950/20"
          role="status"
        >
          {loginSuccessToast}
        </div>
      )}
      <AnimatePresence>
        {currentUser?.role === 'admin' && ticketNotification && (
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            className="admin-notification-toast fixed right-4 top-24 z-[120] w-[min(380px,calc(100vw-2rem))] rounded-xl border border-white bg-zinc-950 p-4 text-white shadow-2xl shadow-white/30"
          >
            <div className="flex items-start gap-3">
              <span className="mt-1 h-3 w-3 shrink-0 animate-pulse rounded-full bg-white" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-white">
                  New Ticket Received
                </p>
                <p className="mt-1 font-semibold">
                  {ticketNotification.user}, Room {ticketNotification.roomNo}
                </p>
                <p className="mt-1 text-sm text-zinc-300">
                  Requested {ticketNotification.item}
                </p>
              </div>
              <button
                onClick={() => setTicketNotification(null)}
                className="text-zinc-400 hover:text-white"
                aria-label="Dismiss notification"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>
          </motion.div>
        )}
        {currentUser?.role === 'admin' && deliveryNotification && (
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            className="admin-notification-toast fixed right-4 top-44 z-[120] w-[min(380px,calc(100vw-2rem))] rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950 shadow-2xl shadow-emerald-100"
          >
            <div className="flex items-start gap-3">
              <span className="mt-1 h-3 w-3 shrink-0 animate-pulse rounded-full bg-emerald-500" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-700">
                  Delivery Confirmed
                </p>
                <p className="mt-1 font-semibold">
                  {deliveryNotification.item} delivered
                </p>
                <p className="mt-1 text-sm text-emerald-700">
                  {deliveryNotification.user} received linen at {getDeliveryAddress(deliveryNotification)}.
                </p>
              </div>
              <button
                onClick={() => setDeliveryNotification(null)}
                className="text-emerald-600 hover:text-emerald-950"
                aria-label="Dismiss delivery notification"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      
      {/* Header element */}
      <header className="admin-header fixed top-0 z-50 border-b border-blue-700 bg-blue-600 backdrop-blur-md">
        <div className="pointer-events-none absolute inset-x-20 top-1/2 z-40 -translate-y-1/2 text-center sm:inset-x-32">
          <h1 className="admin-header-title truncate text-base font-bold tracking-tight text-white sm:text-lg">
            {tabHeadings[activeTab]}
          </h1>
        </div>
        <div ref={profileMenuRef} className="absolute right-4 top-3 z-50 sm:right-5 sm:top-4">
          <button
            type="button"
            aria-expanded={profileOpen}
            aria-label={profileButtonLabel}
            onClick={() => setProfileOpen((open) => !open)}
            className="admin-header-icon-button flex h-10 w-10 items-center justify-center rounded-full border border-blue-400 bg-blue-700 text-white shadow-lg hover:bg-blue-800 hover:text-white"
          >
            <UserCircle className="h-6 w-6" />
          </button>

          {profileOpen && (
            <div className="admin-profile-menu absolute right-0 mt-2 w-56 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 shadow-xl">
              <div className="admin-profile-menu-details border-b border-zinc-800 px-4 py-3">
                <p className="admin-profile-name truncate text-sm font-semibold text-white">{adminDisplayName}</p>
                <p className="admin-profile-role text-xs uppercase text-zinc-500">{profileRoleLabel}</p>
                <p className="admin-profile-status mt-1 text-xs">Signed in</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  handleLogout();
                }}
                className="admin-profile-logout flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-white hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          )}
        </div>

        <div className="w-full px-4 py-3 pr-16 sm:px-5 sm:py-4 sm:pr-20 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 sm:gap-4">
          
          {/* Logo & title context */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open dashboard navigation"
              aria-controls="admin-dashboard-sidebar"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(true)}
              className="admin-sidebar-open-button admin-header-icon-button flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-400 bg-blue-700 text-white shadow-sm hover:bg-blue-800 hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="admin-header-logo shrink-0 p-2 sm:p-2.5 rounded-xl border border-blue-400 bg-blue-700 shadow-lg shadow-blue-900/20 text-white">
              <Shirt className="w-6 h-6" />
            </div>
            <p className="admin-header-brand min-w-0 truncate text-base font-bold tracking-tight text-white sm:text-lg">
              {shellBrandLabel}
            </p>
          </div>

          {/* Time & Quick Stats on header */}
          <div className="admin-header-meta grid grid-cols-2 gap-2 text-xs font-mono text-white sm:flex sm:items-center sm:justify-end sm:gap-4">
            <span className="inline-flex items-center justify-center rounded-full border border-white/30 bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
              {profileRoleLabel}
            </span>
            <div className="text-right hidden md:block">
              <span className="block text-[10px] text-zinc-500">Live Server Clock · IST</span>
              <span>{istTime}</span>
            </div>
            
          </div>

        </div>
      </header>

      {/* Main Layout Area */}
      <main className="w-full px-3 py-4 sm:px-5 sm:py-6 space-y-6">
        {currentUser?.role === 'admin' && ticketNotification && (
          <section className="rounded-xl border-2 border-white bg-white p-4 text-zinc-950 shadow-lg shadow-white/10">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="mt-1 h-3 w-3 shrink-0 animate-pulse rounded-full bg-white" />
                <div>
                  <p className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900">
                    {newRequestCount} new request alert{newRequestCount === 1 ? '' : 's'}
                  </p>
                  <h2 className="mt-1 text-lg font-bold">
                    Room {ticketNotification.roomNo}: {ticketNotification.item}
                  </h2>
                  <p className="text-sm text-zinc-700">
                    Raised by {ticketNotification.user}. Request #{ticketNotification.id}.
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setTicketNotification(null);
                  setNewRequestCount(0);
                }}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-zinc-900 hover:bg-slate-100"
              >
                Mark Seen
              </button>
            </div>
          </section>
        )}
        {currentUser?.role === 'admin' && deliveryNotification && (
          <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="mt-1 h-3 w-3 shrink-0 animate-pulse rounded-full bg-emerald-500" />
                <div>
                  <p className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-700">
                    Linen delivered
                  </p>
                  <h2 className="mt-1 text-lg font-bold">
                    {deliveryNotification.item} was delivered to {getDeliveryAddress(deliveryNotification)}
                  </h2>
                  <p className="text-sm text-emerald-700">
                    Confirmed by {deliveryNotification.user}. Request #{deliveryNotification.id}.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDeliveryNotification(null)}
                className="rounded-lg border border-emerald-300 bg-white px-4 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
              >
                Mark Seen
              </button>
            </div>
          </section>
        )}

        {/* Bug Explained Banner */}
        <AnimatePresence>
          {showBugExplained && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="bg-white/20 border border-white/40 p-4 pt-14 sm:p-5 sm:pr-48 rounded-xl relative overflow-hidden"
            >
              <button 
                onClick={() => setShowBugExplained(false)}
                className="absolute right-3 top-3 sm:right-4 sm:top-4 text-zinc-400 hover:text-white transition text-[11px] sm:text-xs font-mono bg-zinc-900 hover:bg-zinc-800 px-2.5 py-1.5 rounded"
              >
                Dismiss Explanation
              </button>

              <div className="flex items-start gap-3 sm:gap-4">
                <div className="p-2 bg-white/20 rounded-lg text-white shrink-0">
                  <HelpCircle className="w-5 h-5" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-md font-sans font-bold text-white">Diagnostic Report: What was wrong with your application structure?</h3>
                  <p className="text-xs text-zinc-400 leading-relaxed max-w-4xl">
                    In your screenshot explorer, critical configuration and entry points (including <code className="text-white font-mono">App.tsx</code>, <code className="text-white font-mono">main.tsx</code>, and <code className="text-white font-mono">index.css</code>) were **accidentally dragged inside the <code className="text-white font-mono">src/data/</code> folder**.
                  </p>
                  <p className="text-xs text-zinc-400 leading-relaxed max-w-4xl">
                    Since the bundler references <code className="text-white font-mono">/src/main.tsx</code> from <em className="italic">index.html</em> to launch, the bundler ended up serving the **blank starting boilerplate template** (the standard Vite welcome page shown in your browser screenshot) because it could not detect your relocated elements.
                  </p>
                  <div className="text-[11px] text-white font-mono pt-1">
                    ✔ We have restored and fully written the core operational suite with clean, modular folder boundaries here in AI Studio for you!
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="admin-dashboard-layout">
          {/* Dashboard sidebar navigation */}
          {sidebarOpen && (
            <button
              type="button"
              className="admin-sidebar-backdrop"
              aria-label="Close dashboard navigation"
              onClick={() => setSidebarOpen(false)}
            />
          )}
          <aside
            id="admin-dashboard-sidebar"
            className={`admin-section-sidebar rounded-xl border border-slate-200 bg-white p-2 shadow-xl ${
              sidebarOpen ? 'is-open' : ''
            }`}
            role="tablist"
            aria-label="Admin dashboard sections"
          >
            {[
              { id: 'analytics', label: 'Overview Dashboard', icon: <BarChart3 className="w-4.5 h-4.5" /> },
              { id: 'requests', label: 'User Requests', icon: <AlertCircle className="w-4.5 h-4.5" /> },
              { id: 'request-history', label: 'Request History', icon: <Clock className="w-4.5 h-4.5" /> },
              { id: 'masters', label: 'Masters', icon: <Wrench className="w-4.5 h-4.5" /> },
              { id: 'complaints', label: 'Notifications', icon: <MessageCircle className="w-4.5 h-4.5" /> },
              { id: 'feedback', label: 'Feedback', icon: <Star className="w-4.5 h-4.5" /> },
              { id: 'inventory', label: 'Linen Inventory Audit', icon: <Inbox className="w-4.5 h-4.5" /> },
              { id: 'collection-history', label: 'Collected Linen History', icon: <Clock className="w-4.5 h-4.5" /> },
              { id: 'cycles', label: 'Active Laundry Cycles', icon: <RefreshCw className="w-4.5 h-4.5" /> },
              { id: 'daily-report', label: 'Daily Clean/Store Report', icon: <CheckCircle2 className="w-4.5 h-4.5" /> },
            ]
              .filter((tab) =>
                currentUser?.role === 'support'
                  ? tab.id === 'inventory' ||
                    tab.id === 'collection-history' ||
                    tab.id === 'cycles' ||
                    tab.id === 'daily-report'
                  : tab.id !== 'cycles' &&
                    tab.id !== 'inventory' &&
                    tab.id !== 'collection-history' &&
                    tab.id !== 'daily-report',
              )
              .map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id as TabType);
                  if (tab.id === 'complaints') {
                    setNewComplaintCount(0);
                  }
                  setSidebarOpen(false);
                }}
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`admin-sidebar-tab flex min-h-11 w-full shrink-0 items-center gap-2 rounded-lg px-3 py-3 text-left text-xs font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-sky-100 text-sky-900 font-bold'
                    : 'text-zinc-500 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2">
                  {tab.icon}
                  <span>{tab.label}</span>
                </span>
              </button>
            ))}
          </aside>

        {/* Render Active View Tab */}
        <div className="admin-dashboard-content min-h-[450px]">
          {activeTab === 'requests' && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  {queueSummaryStatuses.map((status) => (
                    <div
                      key={status}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm"
                    >
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                        {status}
                      </span>
                      <span className="text-base font-bold leading-none text-slate-950">
                        {linenRequests.filter((request) => request.status === status).length}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                  <label htmlFor="request-id-search" className="sr-only">
                    Search Order ID
                  </label>
                  <input
                    id="request-id-search"
                    type="search"
                    inputMode="numeric"
                    value={requestIdSearch}
                    onChange={(event) => setRequestIdSearch(event.target.value)}
                    placeholder="Search order ID"
                    className="min-h-9 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-sm outline-none focus:border-sky-300 focus:ring-2 focus:ring-sky-100 sm:w-44"
                  />
                  <button
                    onClick={() => void loadLinenRequests()}
                    className="min-h-9 shrink-0 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
                  >
                    Refresh Requests
                  </button>
                </div>
              </div>

              {requestError && (
                <p className="mb-3 rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900">
                  {requestError}
                </p>
              )}

              <div className="admin-request-history-table-wrap overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="admin-request-history-table min-w-[1040px] w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      {['ID', 'User', 'Room', 'Item', 'Qty', 'Priority', 'Location', 'Created', 'Status', 'Action'].map((heading) => (
                        <th key={heading} className="px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {visibleLinenRequests.map((request) => {
                      const savedStatus = request.status;
                      const isSaving = updatingRequestId === request.id;
                      const hasNoAction =
                        savedStatus === 'Accepted' ||
                        savedStatus === 'Rejected' ||
                        savedStatus === 'Completed' ||
                        isIssuedHistoryStatus(savedStatus);

                      const statusHighlight =
                        savedStatus === 'Accepted'
                          ? 'admin-request-row--accepted'
                          : savedStatus === 'Rejected'
                            ? 'admin-request-row--rejected'
                            : savedStatus === 'Issued'
                              ? 'admin-request-row--issued'
                              : savedStatus === 'Received'
                                ? 'admin-request-row--received'
                                : savedStatus === 'Completed'
                                  ? 'admin-request-row--received'
                                : '';

                      return (
                        <tr key={request.id} className={`admin-request-row align-top text-slate-900 ${statusHighlight}`}>
                          <td className="whitespace-nowrap px-3 py-3 font-mono font-bold text-slate-950">#{request.id}</td>
                          <td className="max-w-[10rem] px-3 py-3 font-semibold text-slate-950">
                            <span className="block truncate">{request.user}</span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-slate-900">{request.roomNo || 'N/A'}</td>
                          <td className="max-w-[16rem] px-3 py-3 font-semibold text-slate-950">
                            <span className="block whitespace-normal">{request.item}</span>
                            {(request.desiredDate || request.notes) && (
                              <span className="mt-1 block truncate text-[10px] font-normal text-slate-500">
                                {[request.desiredDate, request.notes].filter(Boolean).join(' | ')}
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-slate-900">{request.quantity}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-slate-900">{request.priority || 'Normal'}</td>
                          <td className="max-w-[9rem] px-3 py-3 text-slate-900">
                            <span className="block truncate">{request.location || 'N/A'}</span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px] text-slate-600">
                            {new Date(request.createdAt).toLocaleString([], {
                              month: 'short',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="px-3 py-3">
                            <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
                              savedStatus === 'Accepted'
                                ? 'bg-emerald-100 text-emerald-700'
                                : savedStatus === 'Rejected'
                                  ? 'bg-rose-100 text-rose-700'
                                  : savedStatus === 'Completed'
                                    ? 'bg-violet-100 text-violet-700'
                                  : isIssuedHistoryStatus(savedStatus)
                                    ? 'bg-sky-100 text-sky-700'
                                    : 'bg-slate-100 text-slate-700'
                            }`}>
                              {savedStatus}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            {hasNoAction ? (
                              <span className="inline-flex min-h-8 items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-500">
                                No action
                              </span>
                            ) : (
                              <div className="flex items-center gap-2">
                                {savedStatus === 'Accepted' ? (
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => void updateLinenRequest(request.id, 'Issued')}
                                    className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-sky-300 bg-sky-50 px-2.5 text-xs font-bold text-sky-700 hover:bg-sky-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    {isSaving ? 'Saving' : 'Issue'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => void updateLinenRequest(request.id, 'Accepted')}
                                    className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    {isSaving ? 'Saving' : 'Accept'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isSaving || savedStatus === 'Rejected'}
                                  onClick={() => void updateLinenRequest(request.id, 'Rejected')}
                                  className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Reject
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {visibleLinenRequests.length === 0 && !requestError && (
                  <p className="rounded-lg border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
                    {requestIdSearch.trim()
                      ? 'No request found for that order ID.'
                      : 'No user requests have arrived yet.'}
                  </p>
                )}
              </div>
            </section>
          )}

          {activeTab === 'request-history' && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-slate-500">
                    Sent linen report
                  </p>
                  <h2 className="text-lg font-bold text-slate-950">Linen Sent To Users</h2>
                </div>
                <div className="grid gap-2 sm:grid-cols-[220px_auto] sm:items-end">
                  <label className="block">
                    <span className="mb-1 block text-xs font-bold text-slate-700">Search by date</span>
                    <input
                      type="date"
                      value={requestHistoryDate}
                      onChange={(event) => {
                        setRequestHistoryDate(event.target.value);
                        setShowAllRequestHistory(false);
                      }}
                      className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setRequestHistoryDate('');
                      setShowAllRequestHistory(false);
                    }}
                    className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 text-xs font-bold text-slate-900 shadow-sm hover:bg-slate-50"
                  >
                    Show All
                  </button>
                </div>
              </div>

              <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-lg border border-sky-200 bg-sky-50 p-4">
                  <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-700">
                    Selected Date
                  </p>
                  <p className="mt-2 text-base font-bold text-slate-950">
                    {requestHistoryDate ? formatReportDay(requestHistoryDate) : 'All Dates'}
                  </p>
                </div>
                <div className="rounded-lg border border-violet-200 bg-violet-50 p-4">
                  <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-violet-700">
                    Requests Found
                  </p>
                  <p className="mt-1 text-3xl font-bold text-violet-700">{requestHistoryRows.length}</p>
                </div>
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                  <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-blue-700">
                    No. of Users
                  </p>
                  <p className="mt-1 text-3xl font-bold text-blue-700">{requestHistorySentUserCount}</p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700">
                    Requested Qty Total
                  </p>
                  <p className="mt-1 text-3xl font-bold text-emerald-700">{requestHistoryTotalQuantity}</p>
                </div>
              </div>

              <div className="mb-4 grid gap-3 xl:grid-cols-[1.15fr_0.85fr]">
                <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4">
                  <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-blue-700">
                        Item-wise sent data
                      </p>
                      <h3 className="text-base font-bold text-slate-950">Total Linen Sent By Item</h3>
                    </div>
                    <span className="w-fit rounded-full bg-white px-3 py-1 text-xs font-bold text-blue-700 shadow-sm">
                      {requestHistoryIssuedQuantity} sent
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {requestHistorySentItemRows.map((row) => (
                      <div
                        key={row.item}
                        className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-blue-200 bg-white px-3 py-2"
                      >
                        <span className="min-w-0 truncate text-xs font-bold text-slate-900" title={row.item}>
                          {row.item}
                        </span>
                        <span className="shrink-0 rounded-full bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-700">
                          {row.quantity}
                        </span>
                      </div>
                    ))}
                    {requestHistorySentItemRows.length === 0 && (
                      <p className="rounded-lg border border-dashed border-blue-200 bg-white p-4 text-center text-sm font-medium text-slate-500 sm:col-span-2">
                        No sent linen data for this date.
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-3">
                    <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">
                      User-wise sent data
                    </p>
                    <h3 className="text-base font-bold text-slate-950">Top Users By Sent Qty</h3>
                  </div>
                  <div className="space-y-2">
                    {requestHistorySentUserRows.slice(0, 5).map((row) => (
                      <div
                        key={row.user}
                        className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2"
                      >
                        <span className="min-w-0 truncate text-xs font-bold text-slate-900" title={row.user}>
                          {row.user}
                        </span>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                          {row.quantity}
                        </span>
                      </div>
                    ))}
                    {requestHistorySentUserRows.length === 0 && (
                      <p className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-sm font-medium text-slate-500">
                        No users have received linen for this date.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="min-w-[980px] w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      {['ID', 'Date', 'User', 'Room', 'Item', 'Qty', 'Priority', 'Location', 'Desired Date', 'Status'].map((heading) => (
                        <th key={heading} className="px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {visibleRequestHistoryRows.map((request) => (
                      <tr key={request.id} className="text-slate-900 hover:bg-slate-50">
                        <td className="whitespace-nowrap px-3 py-3 font-mono font-bold text-sky-700">#{request.id}</td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px] text-slate-600">
                          {new Date(request.createdAt).toLocaleString([], {
                            month: 'short',
                            day: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="max-w-[12rem] px-3 py-3 font-semibold text-slate-950">
                          <span className="block truncate">{request.user}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-900">{request.roomNo}</td>
                        <td className="admin-request-history-item-cell max-w-[28rem] px-3 py-3 font-semibold text-slate-950">
                          <span className="block whitespace-normal break-words leading-relaxed" title={request.item}>{request.item}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-sm font-bold text-slate-950">
                          {request.quantity}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-900">{request.priority || 'Normal'}</td>
                        <td className="max-w-[12rem] px-3 py-3 text-slate-900">
                          <span className="block truncate">{request.location || 'N/A'}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-900">
                          {request.desiredDate || 'N/A'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            request.status === 'Rejected'
                              ? 'bg-rose-50 text-rose-700'
                              : request.status === 'Completed'
                                ? 'bg-violet-50 text-violet-700'
                              : request.status === 'Issued' || request.status === 'Received'
                                ? 'bg-sky-50 text-sky-700'
                                : request.status === 'Accepted'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-700'
                          }`}>
                            {request.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {requestHistoryRows.length === 0 && (
                  <p className="rounded-lg border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
                    No request history found for the selected date.
                  </p>
                )}
              </div>
              {requestHistoryRows.length > requestHistoryPreviewLimit && (
                <div className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowAllRequestHistory((current) => !current)}
                    className="rounded-lg border border-blue-200 bg-white px-4 py-2 text-xs font-bold text-blue-700 shadow-sm transition hover:bg-blue-50"
                  >
                    {showAllRequestHistory
                      ? 'Show Less'
                      : `Show More (${requestHistoryRows.length - requestHistoryPreviewLimit} more)`}
                  </button>
                </div>
              )}
            </section>
          )}

          {activeTab === 'masters' && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-slate-500">Admin master setup</p>
                  <h2 className="text-lg font-bold text-slate-950">Masters</h2>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    Choose support staff or linen first, then complete the matching master form.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadMasters()}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  Refresh
                </button>
              </div>

              {masterError && (
                <p className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700">
                  {masterError}
                </p>
              )}
              {masterMessage && (
                <p className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">
                  {masterMessage}
                </p>
              )}

              <div className="grid gap-4 lg:grid-cols-2">
                {[
                  {
                    id: 'staff' as const,
                    label: 'Support Staff',
                    detail: 'Create login credentials for laundry support staff.',
                    icon: <Users className="h-6 w-6" />,
                    classes: 'border-violet-200 bg-violet-50 text-violet-800 hover:border-violet-300 hover:bg-violet-100',
                  },
                  {
                    id: 'linen' as const,
                    label: 'Linen',
                    detail: 'Add linen master items and starting stock counts.',
                    icon: <Shirt className="h-6 w-6" />,
                    classes: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-300 hover:bg-emerald-100',
                  },
                ].map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      setSelectedMasterForm(option.id);
                      setMasterError('');
                      setMasterMessage('');
                    }}
                    className={`min-h-32 rounded-lg border p-5 text-left shadow-lg shadow-slate-200/70 transition hover:-translate-y-1 hover:shadow-xl ${option.classes} ${
                      selectedMasterForm === option.id ? 'ring-2 ring-offset-2 ring-slate-400' : ''
                    }`}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="grid h-12 w-12 place-items-center rounded-lg bg-white/80 shadow-sm">
                        {option.icon}
                      </span>
                      {selectedMasterForm === option.id && <CheckCircle2 className="h-5 w-5" />}
                    </span>
                    <span className="mt-4 block text-lg font-black text-slate-950">{option.label}</span>
                    <span className="mt-1 block text-sm font-semibold text-slate-600">{option.detail}</span>
                  </button>
                ))}
              </div>

              {selectedMasterForm && (
                <div className="mt-5">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {selectedMasterForm === 'staff' ? 'Support staff form' : 'Linen form'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedMasterForm(null)}
                      className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Change Option
                    </button>
                  </div>

                  {selectedMasterForm === 'staff' && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        void saveMasterAccount('staff', masterStaffDraft);
                      }}
                      className="rounded-lg border border-violet-100 bg-violet-50/60 p-4 shadow-sm"
                    >
                      <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-violet-700">Add New Staff</p>
                      <h3 className="mt-1 text-base font-bold text-slate-950">Support Staff Credentials</h3>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        <input
                          value={masterStaffDraft.fullName}
                          onChange={(event) => setMasterStaffDraft((draft) => ({ ...draft, fullName: event.target.value }))}
                          placeholder="Full name"
                          className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-violet-400"
                          required
                        />
                        <input
                          type="email"
                          value={masterStaffDraft.email}
                          onChange={(event) => setMasterStaffDraft((draft) => ({ ...draft, email: event.target.value }))}
                          placeholder="Email"
                          className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-violet-400"
                          required
                        />
                        <input
                          inputMode="numeric"
                          maxLength={10}
                          value={masterStaffDraft.phone}
                          onChange={(event) =>
                            setMasterStaffDraft((draft) => ({
                              ...draft,
                              phone: event.target.value.replace(/\D/g, '').slice(0, 10),
                            }))
                          }
                          placeholder="10 digit phone"
                          className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-violet-400"
                          required
                        />
                        <input
                          value={masterStaffDraft.userId}
                          onChange={(event) => setMasterStaffDraft((draft) => ({ ...draft, userId: event.target.value.toUpperCase() }))}
                          placeholder="SUPPORT001"
                          className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-violet-400"
                          required
                        />
                        <div className="relative sm:col-span-2">
                          <input
                            type={showMasterStaffPassword ? 'text' : 'password'}
                            value={masterStaffDraft.password}
                            onChange={(event) => setMasterStaffDraft((draft) => ({ ...draft, password: event.target.value }))}
                            placeholder="Strong password, e.g. Charan@14"
                            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 pr-11 text-sm font-semibold text-slate-900 outline-none focus:border-violet-400"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowMasterStaffPassword((visible) => !visible)}
                            className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-violet-50 hover:text-violet-700"
                            aria-label={showMasterStaffPassword ? 'Hide staff password' : 'Show staff password'}
                          >
                            {showMasterStaffPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                      <p className="mt-2 text-xs font-semibold text-violet-700">
                        Password must be at least 8 characters and include a letter, number, and special character.
                      </p>
                      <button
                        type="submit"
                        disabled={savingMaster === 'staff'}
                        className="mt-3 inline-flex min-h-8 items-center justify-center rounded-md border border-violet-300 bg-violet-100 px-3 text-xs font-bold text-violet-800 hover:bg-violet-200 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {savingMaster === 'staff' ? 'Saving...' : 'Add Staff'}
                      </button>
                    </form>
                  )}

                  {selectedMasterForm === 'linen' && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        void saveMasterLinen();
                      }}
                      className="rounded-lg border border-emerald-100 bg-emerald-50/60 p-4 shadow-sm"
                    >
                      <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700">Add New Linen</p>
                      <h3 className="mt-1 text-base font-bold text-slate-950">Add Linen To Store</h3>
                      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_220px]">
                        <label className="grid gap-1 text-xs font-bold text-slate-700">
                          Linen name
                          <input
                            value={masterLinenDraft.name}
                            onChange={(event) => setMasterLinenDraft((draft) => ({ ...draft, name: event.target.value }))}
                            placeholder="Enter linen name"
                            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-400"
                            required
                          />
                        </label>
                        <label className="grid gap-1 text-xs font-bold text-slate-700">
                          Store quantity
                          <input
                            type="number"
                            min={0}
                            value={masterLinenDraft.available}
                            onChange={(event) =>
                              setMasterLinenDraft((draft) => ({
                                ...draft,
                                available: Math.max(Number(event.target.value || 0), 0),
                              }))
                            }
                            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-400"
                          />
                        </label>
                      </div>
                      <button
                        type="submit"
                        disabled={savingMaster === 'linen'}
                        className="mt-3 min-h-10 w-full rounded-lg border border-emerald-300 bg-emerald-100 px-4 text-sm font-bold text-emerald-800 hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {savingMaster === 'linen' ? 'Saving...' : 'Add Linen'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {selectedMasterForm === 'staff' && (
                <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                    Support Staff ({masterSupportStaff.length})
                  </div>
                  <div className="max-h-56 overflow-auto divide-y divide-slate-100">
                    {masterSupportStaff.map((row) => (
                      <div key={row.userId} className="px-3 py-2 text-xs">
                        <p className="font-bold text-slate-950">{row.fullName}</p>
                        <p className="font-mono text-slate-500">{row.userId}</p>
                        <p className="truncate text-slate-500">{row.email} | {row.phone}</p>
                      </div>
                    ))}
                    {masterSupportStaff.length === 0 && (
                      <p className="px-3 py-4 text-center text-xs text-slate-500">No support staff data yet.</p>
                    )}
                  </div>
                </div>
              )}

              {selectedMasterForm === 'linen' && (
                <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                    Store Linen ({storeLinenRows.length})
                  </div>
                  <div className="max-h-56 overflow-auto divide-y divide-slate-100">
                    {storeLinenRows.map((row) => (
                      <div key={`${row.id}-${row.name}`} className="px-3 py-2 text-xs">
                        <p className="font-bold text-slate-950">{row.name}</p>
                        <p className="text-slate-500">
                          Store quantity {row.available} | In use {row.inUse} | Dirty {row.dirty} | Total {row.total}
                        </p>
                      </div>
                    ))}
                    {storeLinenRows.length === 0 && (
                      <p className="px-3 py-4 text-center text-xs text-slate-500">No linen is available in store yet.</p>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {activeTab === 'complaints' && (
            <section className="admin-complaints-panel rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-950">Notifications</h2>
                </div>
                <button
                  onClick={() => {
                    setNewComplaintCount(0);
                    void loadComplaints();
                  }}
                  className="admin-complaints-refresh rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
                >
                  Refresh Notifications
                </button>
              </div>

              {complaintError && (
                <p className="admin-complaints-error mb-3 rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900">
                  {complaintError}
                </p>
              )}

              <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  ['Open', complaints.filter((complaint) => complaint.status === 'Open').length, 'open'],
                  ['In Review', complaints.filter((complaint) => complaint.status === 'In Review').length, 'review'],
                  ['Resolved', complaints.filter((complaint) => complaint.status === 'Resolved').length, 'resolved'],
                ].map(([label, count, tone]) => (
                  <div key={label} className={`admin-complaint-summary-card admin-complaint-summary-${tone} rounded-lg border border-slate-200 bg-white p-3 shadow-sm`}>
                    <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">{label}</p>
                    <p className="mt-1 text-2xl font-bold text-slate-950">{count}</p>
                  </div>
                ))}
              </div>

              <div className="admin-complaints-table-wrap overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="admin-complaints-table min-w-[920px] w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      {['ID', 'User', 'Room', 'Item', 'Qty', 'Location', 'Notification', 'Admin Message', 'Status', 'Created', 'Action'].map((heading) => (
                        <th key={heading} className="px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {complaints.map((complaint) => (
                      <tr key={complaint.id} className={`admin-complaint-row admin-complaint-row--${complaint.status.toLowerCase().replace(/\s+/g, '-')} align-top text-slate-900 hover:bg-slate-50`}>
                        <td className="whitespace-nowrap px-3 py-3 font-mono font-bold text-slate-950">#{complaint.id}</td>
                        <td className="max-w-[10rem] px-3 py-3 font-semibold text-slate-950">
                          <span className="block truncate">{complaint.user}</span>
                          {complaint.userId && (
                            <span className="mt-1 block truncate text-[10px] font-normal text-slate-500">
                              {complaint.userId}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-900">{complaint.roomNo}</td>
                        <td className="max-w-[9rem] px-3 py-3 font-semibold text-slate-950">
                          <span className="block truncate">{complaint.item}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-900">{complaint.quantity}</td>
                        <td className="max-w-[9rem] px-3 py-3 text-slate-900">
                          <span className="block truncate">{complaint.location || 'N/A'}</span>
                        </td>
                        <td className="max-w-[18rem] px-3 py-3 text-slate-900">
                          {isDeliveryReminder(complaint) && (
                            <span className="admin-complaint-reminder-badge mb-1 inline-flex rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-700">
                              Reminder
                            </span>
                          )}
                          <span className="block whitespace-normal leading-relaxed">{getComplaintDescription(complaint)}</span>
                        </td>
                        <td className="max-w-[16rem] px-3 py-3 text-slate-900">
                          <span className="block whitespace-normal leading-relaxed">
                            {complaint.responseMessage || 'Not sent yet.'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span className={`admin-complaint-status-pill admin-complaint-status-${complaint.status.toLowerCase().replace(/\s+/g, '-')} rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-900`}>
                            {complaint.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px] text-slate-600">
                          {new Date(complaint.createdAt).toLocaleString([], {
                            month: 'short',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <button
                            type="button"
                            disabled={respondingComplaintId === complaint.id || Boolean(complaint.responseMessage)}
                            onClick={() => void sendComplaintResponse(complaint)}
                            className="admin-complaint-action rounded-lg border border-sky-300 bg-sky-100 px-3 py-2 text-xs font-bold text-sky-900 hover:bg-sky-200 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400"
                          >
                            {respondingComplaintId === complaint.id
                              ? 'Sending...'
                              : complaint.responseMessage
                                ? 'Sent'
                                : isDeliveryReminder(complaint)
                                  ? 'Send Apology'
                                  : 'Send Message'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {complaints.length === 0 && !complaintError && (
                  <p className="rounded-lg border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
                    No notifications have arrived yet.
                  </p>
                )}
              </div>
            </section>
          )}

          {activeTab === 'feedback' && (
            <section className="admin-feedback-panel rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-slate-500">User service ratings</p>
                  <h2 className="text-lg font-bold text-slate-950">Feedback & Ratings</h2>
                </div>
                <button
                  onClick={() => void loadFeedback()}
                  className="admin-feedback-refresh rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
                >
                  Refresh Feedback
                </button>
              </div>

              {feedbackError && (
                <p className="admin-feedback-error mb-3 rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900">
                  {feedbackError}
                </p>
              )}

              <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="admin-feedback-summary-card admin-feedback-summary-rating rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Average Rating</p>
                  <p className="mt-1 text-2xl font-bold text-slate-950">
                    {feedback.length
                      ? (feedback.reduce((sum, item) => sum + item.rating, 0) / feedback.length).toFixed(1)
                      : '0.0'} / 5
                  </p>
                </div>
                <div className="admin-feedback-summary-card admin-feedback-summary-total rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Total Feedback</p>
                  <p className="mt-1 text-2xl font-bold text-slate-950">{feedback.length}</p>
                </div>
              </div>

              <div className="admin-feedback-table-wrap overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="admin-feedback-table min-w-[760px] w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      {['ID', 'User', 'Rating', 'Comments', 'Created'].map((heading) => (
                        <th key={heading} className="px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {feedback.map((feedbackItem) => (
                      <tr key={feedbackItem.id} className="admin-feedback-row align-top text-slate-900 hover:bg-slate-50">
                        <td className="whitespace-nowrap px-3 py-3 font-mono font-bold text-slate-950">#{feedbackItem.id}</td>
                        <td className="max-w-[12rem] px-3 py-3 font-semibold text-slate-950">
                          <span className="block truncate">{feedbackItem.user}</span>
                          {feedbackItem.userId && (
                            <span className="mt-1 block truncate text-[10px] font-normal text-slate-500">
                              {feedbackItem.userId}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span className="admin-feedback-rating-pill inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 shadow-sm shadow-amber-100">
                            <Star className="h-3.5 w-3.5" fill="currentColor" />
                            {feedbackItem.rating} / 5
                          </span>
                        </td>
                        <td className="max-w-[24rem] px-3 py-3 text-slate-900">
                          <span className="block whitespace-normal leading-relaxed">{feedbackItem.comments || 'No comments provided.'}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px] text-slate-600">
                          {new Date(feedbackItem.createdAt).toLocaleString([], {
                            month: 'short',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {feedback.length === 0 && !feedbackError && (
                  <p className="rounded-lg border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
                    No feedback has arrived yet.
                  </p>
                )}
              </div>
            </section>
          )}

          {activeTab === 'analytics' && (
            <AnalyticsDashboard 
              items={items}
              batches={batches}
              staff={staff}
              logs={logs}
              onAddLog={addLog}
              onClearLogs={clearLogs}
              linenRequests={linenRequests}
              requestError={requestError}
              onRefreshRequests={() => void loadLinenRequests()}
              dirtyCollections={dirtyCollections}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryTracker 
              items={items}
              batches={batches}
              dirtyCollections={dirtyCollections}
              cleaningRecords={cleaningRecords}
              storeSubmissions={storeSubmissions}
              onUpdateItems={updateItems}
              onAddCleaningRecord={(record) =>
                updateCleaningRecords((currentRecords) => [record, ...currentRecords])
              }
              onAddLog={addLog}
            />
          )}

          {activeTab === 'collection-history' && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-slate-500">
                    Collected Linen
                  </p>
                  <h2 className="text-lg font-bold text-slate-950">
                    History of Collected Dirty Linen
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center sm:min-w-[280px]">
                  {[
                    ['Records', collectionHistoryRows.length, 'text-blue-700 bg-blue-50 border-blue-200'],
                    ['Total Qty', collectionHistoryTotalQuantity, 'text-rose-700 bg-rose-50 border-rose-200'],
                  ].map(([label, value, tone]) => (
                    <div key={label} className={`rounded-lg border p-3 ${tone}`}>
                      <p className="text-[10px] font-mono font-bold uppercase tracking-wider">{label}</p>
                      <p className="mt-1 text-2xl font-bold">{value}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mb-4 grid gap-2 lg:grid-cols-[1fr_220px_auto]">
                <input
                  type="search"
                  value={collectionHistorySearch}
                  onChange={(event) => setCollectionHistorySearch(event.target.value)}
                  placeholder="Search item, department, member, source"
                  className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-sm outline-none focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                />
                <input
                  type="date"
                  value={collectionHistoryDate}
                  onChange={(event) => setCollectionHistoryDate(event.target.value)}
                  className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 shadow-sm outline-none focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                />
                {(collectionHistorySearch || collectionHistoryDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCollectionHistorySearch('');
                      setCollectionHistoryDate('');
                    }}
                    className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="min-w-[820px] w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      {['Date & Time', 'Item', 'Department', 'Collected Member', 'Source', 'Qty'].map((heading) => (
                        <th key={heading} className="px-4 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {collectionHistoryRows.map((record) => (
                      <tr key={record.id} className="text-slate-900 hover:bg-slate-50">
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-600">
                          {new Date(record.collectedAt).toLocaleString([], {
                            month: 'short',
                            day: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-950">{record.itemType}</td>
                        <td className="px-4 py-3 font-semibold text-slate-800">{record.department}</td>
                        <td className="px-4 py-3 font-semibold text-slate-950">{record.collectedBy}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-slate-600">
                            {record.source || 'manual'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-base font-bold text-blue-700">{record.quantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {collectionHistoryRows.length === 0 && (
                  <p className="rounded-lg border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
                    No collected linen history found.
                  </p>
                )}
              </div>

              <p className="mt-3 text-xs font-medium text-slate-500">
                Showing {collectionHistoryRows.length} collected records across {collectionHistoryItemCount} linen items.
              </p>
            </section>
          )}

          {activeTab === 'cycles' && (
            <LaundryCycle 
              batches={batches}
              items={items}
              cycleTimingRules={cycleTimingRules}
              dirtyCollections={dirtyCollections}
              cleaningRecords={cleaningRecords}
              staff={staff}
              onUpdateBatches={updateBatches}
              onDispatchBatch={handleDispatchBatch}
              onAddCleaningRecord={(record) =>
                updateCleaningRecords((currentRecords) => [record, ...currentRecords])
              }
              onRestockBatch={handleRestockBatch}
              onReportDelay={reportLaundryDelayToAdmin}
              onAddLog={addLog}
            />
          )}

          {activeTab === 'daily-report' && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-slate-500">
                    Daily Linen Movement
                  </p>
                  <h2 className="text-lg font-bold text-slate-950">
                    Cleaned Linen and Store Submission
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center sm:min-w-[260px]">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                    <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700">
                      Clean Ready
                    </p>
                    <p className="mt-1 text-2xl font-bold text-emerald-700">
                      {cleanReadyLinen}
                    </p>
                  </div>
                  <div className="rounded-lg border border-sky-200 bg-sky-50 p-3">
                    <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-700">
                      Store Submitted
                    </p>
                    <p className="mt-1 text-2xl font-bold text-sky-700">
                      {totalStoreSubmittedLinen}
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="min-w-[620px] w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      {['Date', 'Cleaned Linen', 'Submitted To Store', 'Ready Balance'].map((heading) => (
                        <th key={heading} className="px-4 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {dailyCleanStoreRows.map((row) => (
                      <tr key={row.day} className="text-slate-900 hover:bg-slate-50">
                        <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-slate-950">
                          {formatReportDay(row.day)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-700">
                            {row.cleaned}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full bg-sky-50 px-3 py-1 text-sm font-bold text-sky-700">
                            {row.submitted}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full bg-amber-50 px-3 py-1 text-sm font-bold text-amber-700">
                            {row.readyBalance}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {dailyCleanStoreRows.length === 0 && (
                  <p className="rounded-lg border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
                    No cleaned or submitted linen data has been recorded yet.
                  </p>
                )}
              </div>

              <div className="mt-5 rounded-xl border border-sky-200 bg-sky-50/60 p-4">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-700">
                      Admin Store History
                    </p>
                    <h3 className="text-base font-bold text-slate-950">
                      Linen Submitted To Admin Store
                    </h3>
                  </div>
                  <span className="inline-flex w-fit rounded-full border border-sky-200 bg-white px-3 py-1 text-xs font-bold text-sky-700">
                    {storeSubmissionHistoryRows.length} records
                  </span>
                </div>

                <div className="overflow-x-auto rounded-lg border border-sky-200 bg-white shadow-sm">
                  <table className="min-w-[760px] w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-sky-50">
                      <tr>
                        {['Linen Type', 'Date', 'Time', 'Qty', 'Submitted By', 'Batch ID'].map((heading) => (
                          <th key={heading} className="px-4 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {storeSubmissionHistoryRows.map((record) => {
                        const submittedDate = new Date(record.submittedAt);

                        return (
                          <tr key={record.id} className="text-slate-900 hover:bg-sky-50/70">
                            <td className="px-4 py-3 font-bold text-slate-950">{record.itemType}</td>
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] font-bold text-slate-700">
                              {submittedDate.toLocaleDateString([], {
                                month: 'short',
                                day: '2-digit',
                                year: 'numeric',
                              })}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-600">
                              {submittedDate.toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-flex rounded-full bg-sky-50 px-3 py-1 text-sm font-bold text-sky-700">
                                {record.quantity}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-800">
                              {record.submittedBy || 'Support Staff'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] font-bold text-slate-600">
                              {record.batchId}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {storeSubmissionHistoryRows.length === 0 && (
                    <p className="rounded-lg border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
                      No linen has been submitted to admin store yet.
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}

        </div>
        </div>

      </main>

      {/* Footer credits banner */}
      <footer className="border-t border-zinc-900 mt-20 bg-zinc-950/40">
        <div className="w-full px-4 py-7 sm:px-5 sm:py-8 flex flex-col md:flex-row justify-between items-start md:items-center text-xs text-zinc-500 gap-4">
          <div className="max-w-xl">
            <p className="font-semibold text-zinc-400">LinenFlow command system</p>
            <p className="mt-1">Designed with desktop precision and strict performance standards.</p>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 font-mono">
            <span>Server: ONLINE</span>
            <span>Logs: CONNECTED</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
