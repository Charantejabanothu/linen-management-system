import React, { useEffect, useRef, useState } from 'react';
import { CycleTimingRule, LinenItem, LaundryBatch, StaffMember, SystemLog } from './types';
import { 
  initialLinenItems, 
  initialStaff, 
  initialBatches, 
  initialLogs 
} from './initialData';
import AnalyticsDashboard from '../components/AnalyticsDAshboard';
import InventoryTracker from '../components/inventoryTracker';
import LaundryCycle from '../components/LaundryCycle';
import StaffEfficiency from '../components/StaffEfficiency';
import { 
  BarChart3, 
  Inbox, 
  RefreshCw, 
  Users, 
  Wrench, 
  Clock, 
  AlertCircle,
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

type TabType = 'analytics' | 'requests' | 'complaints' | 'feedback' | 'inventory' | 'cycles' | 'staff';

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

const tabHeadings: Record<TabType, string> = {
  analytics: 'Overview Dashboard',
  requests: 'User Requests',
  complaints: 'Complaints',
  feedback: 'Feedback & Ratings',
  inventory: 'Linen Inventory Audit',
  cycles: 'Active Laundry Cycles',
  staff: 'Attendants & Efficiency',
};

type SessionUser = {
  fullName: string;
  userId: string;
  role: 'admin';
};

type LinenRequest = {
  id: number;
  user: string;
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
};

type StateUpdater<T> = T | ((current: T) => T);
type OperationalStateEvent = {
  key: keyof OperationalState;
  value: unknown;
};

function getDefaultApiUrl() {
  if (typeof window === 'undefined') {
    return 'http://localhost:5000';
  }

  return `${window.location.protocol}//${window.location.hostname || 'localhost'}:5000`;
}

const API_URL = import.meta.env.VITE_API_URL || getDefaultApiUrl();
const LOGIN_URL = import.meta.env.VITE_LOGIN_URL || 'http://localhost:5173';
const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
const requestStatuses: LinenRequest['status'][] = [
  'Accepted',
  'Rejected',
  'Issued',
  'Received',
];
const deliveryReminderPrefix = 'Delivery reminder:';
const deliveryReminderResponse =
  'Your order has been accepted. We apologize for the delay, and our team will deliver it as soon as possible.';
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
  const params = new URLSearchParams(window.location.search);
  const authenticated = params.get('auth') === 'true';
  const userId = params.get('userId');
  const userRole = params.get('userRole');
  const userName = params.get('userName');

  if (authenticated && (!userId || userRole !== 'admin')) {
    localStorage.removeItem('isAuthenticated');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userId');
    localStorage.removeItem('userName');
    window.history.replaceState(null, '', window.location.pathname);
    return null;
  }

  if (authenticated && userId) {
    localStorage.setItem('isAuthenticated', 'true');
    localStorage.setItem('userRole', 'admin');
    localStorage.setItem('userId', userId);
    localStorage.setItem('userName', userName || userId);
    window.history.replaceState(null, '', window.location.pathname);
  }

  const isAuthenticated = localStorage.getItem('isAuthenticated') === 'true';
  const storedRole = localStorage.getItem('userRole');
  const storedUserId = localStorage.getItem('userId');

  if (!isAuthenticated || storedRole !== 'admin' || !storedUserId) {
    return null;
  }

  return {
    fullName: localStorage.getItem('userName') || storedUserId,
    userId: storedUserId,
    role: 'admin',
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
  const [activeTab, setActiveTab] = useState<TabType>('requests');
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
  const [linenRequests, setLinenRequests] = useState<LinenRequest[]>([]);
  const [requestError, setRequestError] = useState('');
  const [updatingRequestId, setUpdatingRequestId] = useState<number | null>(null);
  const [draftRequestStatuses, setDraftRequestStatuses] = useState<Record<number, LinenRequest['status']>>({});
  const [requestIdSearch, setRequestIdSearch] = useState('');
  const [ticketNotification, setTicketNotification] = useState<LinenRequest | null>(null);
  const [deliveryNotification, setDeliveryNotification] = useState<LinenRequest | null>(null);
  const [newRequestCount, setNewRequestCount] = useState(0);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [complaintError, setComplaintError] = useState('');
  const [respondingComplaintId, setRespondingComplaintId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [feedbackError, setFeedbackError] = useState('');
  const [complaintNotification, setComplaintNotification] = useState<Complaint | null>(null);
  const [newComplaintCount, setNewComplaintCount] = useState(0);
  const knownRequestIds = useRef<Set<number>>(new Set());
  const knownRequestStatuses = useRef<Map<number, LinenRequest['status']>>(new Map());
  const requestBaselineReady = useRef(false);
  const knownComplaintIds = useRef<Set<number>>(new Set());
  const complaintBaselineReady = useRef(false);
  const knownFeedbackIds = useRef<Set<number>>(new Set());
  const feedbackBaselineReady = useRef(false);
  const operationsLoaded = useRef(false);
  
  // Bug alert box state
  const [showBugExplained, setShowBugExplained] = useState(false);

  const updateItems = React.useCallback((next: StateUpdater<LinenItem[]>) => {
    setItems((current) => {
      const updated = typeof next === 'function' ? next(current) : next;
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

  useEffect(() => {
    if (!currentUser) {
      return;
    }

    let cancelled = false;

    loadOperationalState()
      .then(({ state }) => {
        if (cancelled) {
          return;
        }

        setItems(Array.isArray(state.items) ? state.items : initialLinenItems);
        setBatches(Array.isArray(state.batches) ? state.batches : initialBatches);
        setCycleTimingRules(
          Array.isArray(state.cycleTimingRules)
            ? state.cycleTimingRules
            : defaultCycleTimingRules,
        );
        setStaff(Array.isArray(state.staff) ? state.staff : initialStaff);
        setLogs(Array.isArray(state.logs) ? state.logs : initialLogs);
        operationsLoaded.current = true;

        if (!state.items) void saveOperationalState('items', initialLinenItems);
        if (!state.batches) void saveOperationalState('batches', initialBatches);
        if (!state.cycleTimingRules) {
          void saveOperationalState('cycleTimingRules', defaultCycleTimingRules);
        }
        if (!state.staff) void saveOperationalState('staff', initialStaff);
        if (!state.logs) void saveOperationalState('logs', initialLogs);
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

    const loadOperationalState = async () => {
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
      } catch (error) {
        setRequestError(
          error instanceof Error
            ? error.message
            : 'Could not refresh operational API state',
        );
      }
    };

    const timer = window.setInterval(() => {
      void loadOperationalState();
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
          const status = getAutomaticCycleStatus(
            elapsedMinutes,
            batch.estimatedMinutes,
            cycleTimingRules,
          );

          return {
            ...batch,
            elapsedMinutes,
            status,
            machineId: getCycleMachine(status),
          };
        }),
      );
    };

    updateCycleProgress();
    const progressTimer = window.setInterval(updateCycleProgress, 60000);
    return () => window.clearInterval(progressTimer);
  }, [cycleTimingRules, currentUser, updateBatches]);

  const announceNewRequest = (newRequest: LinenRequest) => {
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
    setComplaintNotification(newComplaint);
    setNewComplaintCount((count) => count + 1);

    if (
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      new Notification('New linen complaint', {
        body: `${newComplaint.user}, Room ${newComplaint.roomNo}: ${newComplaint.description}`,
      });
    }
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
        throw new Error(data.message || 'Could not load complaints');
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
        error instanceof Error ? error.message : 'Could not load complaints',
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

  useEffect(() => {
    if (!currentUser) {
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
    if (!currentUser) {
      return;
    }

    void loadComplaints();
    const fallbackTimer = window.setInterval(
      () => void loadComplaints(),
      30000,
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
    if (!currentUser) {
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
    localStorage.removeItem('isAuthenticated');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userId');
    localStorage.removeItem('userName');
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
      setDraftRequestStatuses((current) => {
        const next = { ...current };
        delete next[requestId];
        return next;
      });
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
  const adminDisplayName = currentUser?.fullName || 'Admin';
  const normalizedRequestIdSearch = requestIdSearch.trim().replace(/^#/, '');
  const visibleLinenRequests = normalizedRequestIdSearch
    ? linenRequests.filter((request) =>
        String(request.id).includes(normalizedRequestIdSearch),
      )
    : linenRequests;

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

  // Re-stock finished batch into inventory
  const handleRestockBatch = (batchId: string) => {
    const targetBatch = batches.find(b => b.id === batchId);
    if (!targetBatch) return;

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
    <div className="light-theme min-h-screen bg-white text-zinc-900 font-sans selection:bg-white selection:text-zinc-900">
      <AnimatePresence>
        {ticketNotification && (
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            className="fixed right-4 top-4 z-[100] w-[min(380px,calc(100vw-2rem))] rounded-xl border border-white bg-zinc-950 p-4 text-white shadow-2xl shadow-white/30"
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
        {deliveryNotification && (
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            className="fixed right-4 top-24 z-[100] w-[min(380px,calc(100vw-2rem))] rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950 shadow-2xl shadow-emerald-100"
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
        {complaintNotification && (
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            className="fixed right-4 top-44 z-[100] w-[min(380px,calc(100vw-2rem))] rounded-xl border border-sky-200 bg-white p-4 text-slate-950 shadow-2xl shadow-sky-100"
          >
            <div className="flex items-start gap-3">
              <span className="mt-1 h-3 w-3 shrink-0 animate-pulse rounded-full bg-sky-400" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-slate-600">
                  {isDeliveryReminder(complaintNotification)
                    ? 'New Reminder Received'
                    : 'New Complaint Received'}
                </p>
                <p className="mt-1 font-semibold">
                  {complaintNotification.user}, Room {complaintNotification.roomNo}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {isDeliveryReminder(complaintNotification)
                    ? `Reminder for ${complaintNotification.quantity} ${complaintNotification.item}`
                    : `Missing ${complaintNotification.quantity} ${complaintNotification.item}`}
                </p>
              </div>
              <button
                onClick={() => setComplaintNotification(null)}
                className="text-slate-400 hover:text-slate-900"
                aria-label="Dismiss complaint notification"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      
      {/* Header element */}
      <header className="admin-header sticky top-0 z-50 border-b border-blue-700 bg-blue-600 backdrop-blur-md">
        <div className="pointer-events-none absolute inset-x-20 top-1/2 z-40 -translate-y-1/2 text-center sm:inset-x-32">
          <h1 className="admin-header-title truncate text-base font-bold tracking-tight text-white sm:text-lg">
            {tabHeadings[activeTab]}
          </h1>
        </div>
        <div ref={profileMenuRef} className="absolute right-4 top-3 z-50 sm:right-5 sm:top-4">
          <button
            type="button"
            aria-expanded={profileOpen}
            aria-label="Admin profile"
            onClick={() => setProfileOpen((open) => !open)}
            className="admin-header-icon-button flex h-10 w-10 items-center justify-center rounded-full border border-blue-400 bg-blue-700 text-white shadow-lg hover:bg-blue-800 hover:text-white"
          >
            <UserCircle className="h-6 w-6" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-48 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 shadow-xl">
              <div className="border-b border-zinc-800 px-4 py-3">
                <p className="truncate text-sm font-semibold text-white">{adminDisplayName}</p>
                <p className="text-xs uppercase text-zinc-500">Admin Profile</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  handleLogout();
                }}
                className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-white hover:bg-white/10 hover:text-white"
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
              className="admin-header-icon-button flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-400 bg-blue-700 text-white shadow-sm hover:bg-blue-800 hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="admin-header-logo shrink-0 p-2 sm:p-2.5 rounded-xl border border-blue-400 bg-blue-700 shadow-lg shadow-blue-900/20 text-white">
              <Shirt className="w-6 h-6" />
            </div>
            <p className="admin-header-brand min-w-0 truncate text-base font-bold tracking-tight text-white sm:text-lg">
              LinenFlow Command Center
            </p>
          </div>

          {/* Time & Quick Stats on header */}
          <div className="admin-header-meta grid grid-cols-2 gap-2 text-xs font-mono text-white sm:flex sm:items-center sm:justify-end sm:gap-4">
            <div className="text-right hidden md:block">
              <span className="block text-[10px] text-zinc-500">Live Server Clock · IST</span>
              <span>{istTime}</span>
            </div>
            
          </div>

        </div>
      </header>

      {/* Main Layout Area */}
      <main className="w-full px-3 py-4 sm:px-5 sm:py-6 space-y-6">
        {ticketNotification && (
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
        {deliveryNotification && (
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
          <>
            <button
              type="button"
              className="admin-sidebar-backdrop"
              aria-label="Close dashboard navigation"
              onClick={() => setSidebarOpen(false)}
            />
            <aside
          id="admin-dashboard-sidebar"
          className="admin-section-sidebar rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
          role="tablist"
          aria-label="Admin dashboard sections"
        >
          {[
            { id: 'analytics', label: 'Overview Dashboard', icon: <BarChart3 className="w-4.5 h-4.5" /> },
            { id: 'requests', label: `User Requests (${linenRequests.length})`, icon: <AlertCircle className="w-4.5 h-4.5" /> },
            { id: 'complaints', label: `Complaints (${complaints.length})`, icon: <MessageCircle className="w-4.5 h-4.5" /> },
            { id: 'feedback', label: `Feedback (${feedback.length})`, icon: <Star className="w-4.5 h-4.5" /> },
            { id: 'inventory', label: 'Linen Inventory Audit', icon: <Inbox className="w-4.5 h-4.5" /> },
            { id: 'cycles', label: 'Active Laundry Cycles', icon: <RefreshCw className="w-4.5 h-4.5" /> },
            { id: 'staff', label: 'Attendants & Efficiency', icon: <Users className="w-4.5 h-4.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id as TabType);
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
          </>
        )}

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

              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="min-w-[980px] w-full divide-y divide-slate-200 text-left text-xs">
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
                      const selectedStatus =
                        draftRequestStatuses[request.id] ||
                        (requestStatuses.includes(savedStatus) ? savedStatus : requestStatuses[0]);
                      const hasUnsavedStatus =
                        draftRequestStatuses[request.id] !== undefined &&
                        draftRequestStatuses[request.id] !== savedStatus;
                      const isSaving = updatingRequestId === request.id;

                      const statusHighlight =
                        selectedStatus === 'Accepted'
                          ? 'admin-request-row--accepted'
                          : selectedStatus === 'Rejected'
                            ? 'admin-request-row--rejected'
                            : selectedStatus === 'Issued'
                              ? 'admin-request-row--issued'
                              : selectedStatus === 'Received'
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
                            <select
                              value={selectedStatus}
                              disabled={isSaving}
                              onChange={(event) =>
                                setDraftRequestStatuses((current) => ({
                                  ...current,
                                  [request.id]: event.target.value as LinenRequest['status'],
                                }))
                              }
                              className="w-36 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 shadow-sm"
                            >
                              {requestStatuses.map((status) => (
                                <option key={status} value={status}>{status}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              disabled={!hasUnsavedStatus || isSaving}
                              onClick={() => void updateLinenRequest(request.id, selectedStatus)}
                              className="min-h-9 rounded-lg border border-sky-300 bg-sky-200 px-3 py-2 text-xs font-bold text-slate-900 hover:bg-sky-300 disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400"
                            >
                              {isSaving ? 'Saving...' : 'Save'}
                            </button>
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

          {activeTab === 'complaints' && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-slate-500">Missed linen reports</p>
                  <h2 className="text-lg font-bold text-slate-950">User Complaints ({complaints.length})</h2>
                </div>
                <button
                  onClick={() => void loadComplaints()}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
                >
                  Refresh Complaints
                </button>
              </div>

              {complaintError && (
                <p className="mb-3 rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900">
                  {complaintError}
                </p>
              )}

              <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  ['Open', complaints.filter((complaint) => complaint.status === 'Open').length],
                  ['In Review', complaints.filter((complaint) => complaint.status === 'In Review').length],
                  ['Resolved', complaints.filter((complaint) => complaint.status === 'Resolved').length],
                ].map(([label, count]) => (
                  <div key={label} className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">{label}</p>
                    <p className="mt-1 text-2xl font-bold text-slate-950">{count}</p>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="min-w-[920px] w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      {['ID', 'User', 'Room', 'Item', 'Qty', 'Location', 'Complaint', 'Admin Message', 'Status', 'Created', 'Action'].map((heading) => (
                        <th key={heading} className="px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {complaints.map((complaint) => (
                      <tr key={complaint.id} className="align-top text-slate-900 hover:bg-slate-50">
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
                            <span className="mb-1 inline-flex rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-700">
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
                          <span className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-900">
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
                            className="rounded-lg border border-sky-300 bg-sky-100 px-3 py-2 text-xs font-bold text-sky-900 hover:bg-sky-200 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400"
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
                    No complaints have arrived yet.
                  </p>
                )}
              </div>
            </section>
          )}

          {activeTab === 'feedback' && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-slate-500">User service ratings</p>
                  <h2 className="text-lg font-bold text-slate-950">Feedback & Ratings ({feedback.length})</h2>
                </div>
                <button
                  onClick={() => void loadFeedback()}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
                >
                  Refresh Feedback
                </button>
              </div>

              {feedbackError && (
                <p className="mb-3 rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900">
                  {feedbackError}
                </p>
              )}

              <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Average Rating</p>
                  <p className="mt-1 text-2xl font-bold text-slate-950">
                    {feedback.length
                      ? (feedback.reduce((sum, item) => sum + item.rating, 0) / feedback.length).toFixed(1)
                      : '0.0'} / 5
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Total Feedback</p>
                  <p className="mt-1 text-2xl font-bold text-slate-950">{feedback.length}</p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="min-w-[760px] w-full divide-y divide-slate-200 text-left text-xs">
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
                      <tr key={feedbackItem.id} className="align-top text-slate-900 hover:bg-slate-50">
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
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 shadow-sm shadow-amber-100">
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
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryTracker 
              items={items}
              onUpdateItems={updateItems}
              onAddLog={addLog}
            />
          )}

          {activeTab === 'cycles' && (
            <LaundryCycle 
              batches={batches}
              cycleTimingRules={cycleTimingRules}
              staff={staff}
              onUpdateBatches={updateBatches}
              onDispatchBatch={handleDispatchBatch}
              onRestockBatch={handleRestockBatch}
              onAddLog={addLog}
            />
          )}

          {activeTab === 'staff' && (
            <StaffEfficiency 
              staff={staff}
              onUpdateStaff={updateStaff}
              onAddLog={addLog}
            />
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
