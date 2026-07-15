export type RequestStatus =
  | "Pending"
  | "Accepted"
  | "Rejected"
  | "Issued"
  | "Received"
  | "Approved"
  | "Completed";

export type RequestActionStatus =
  | "Accepted"
  | "Rejected"
  | "Issued"
  | "Received";

export type LinenRequest = {
  id: number;
  user: string;
  roomNo: string;
  item: string;
  quantity: number;
  status: RequestStatus;
  priority?: "Low" | "Normal" | "High" | "Urgent";
  location?: string | null;
  desiredDate?: string | null;
  notes?: string | null;
  createdAt: string;
};

export type Complaint = {
  id: number;
  user: string;
  userId?: string | null;
  roomNo: string;
  item: string;
  quantity: number;
  location?: string | null;
  description: string;
  status: "Open" | "In Review" | "Resolved";
  responseMessage?: string | null;
  respondedAt?: string | null;
  createdAt: string;
};

export type Feedback = {
  id: number;
  user: string;
  userId?: string | null;
  rating: number;
  comments?: string | null;
  createdAt: string;
};

type ApiError = {
  message?: string;
};

function getDefaultApiUrl() {
  if (typeof window === "undefined") {
    return "http://localhost:5000";
  }

  return `${window.location.protocol}//${window.location.hostname || "localhost"}:5000`;
}

const API_URL = import.meta.env.VITE_API_URL || getDefaultApiUrl();

export type AuthUser = {
  fullName: string;
  userId: string;
  role: "user" | "admin";
};

async function parseResponse<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & ApiError;

  if (!response.ok) {
    throw new Error(data.message || "The server could not complete the request");
  }

  return data;
}

export async function registerUser(input: {
  fullName: string;
  email: string;
  phone: string;
  userId: string;
  password: string;
}) {
  const response = await fetch(`${API_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  return parseResponse<{
    success: boolean;
    message: string;
    user: AuthUser;
  }>(response);
}

export async function loginUser(input: {
  userId: string;
  password: string;
  role: "user" | "admin";
}) {
  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  return parseResponse<{
    success: boolean;
    message: string;
    redirectUrl?: string;
    user: AuthUser;
  }>(response);
}

export async function resetPassword(input: {
  userId: string;
  email: string;
  phone: string;
  password: string;
}) {
  const response = await fetch(`${API_URL}/api/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  return parseResponse<{ success: boolean; message: string }>(response);
}

export async function createRequest(input: {
  user: string;
  roomNo: string;
  item: string;
  quantity: number;
  priority?: "Low" | "Normal" | "High" | "Urgent";
  location?: string;
  desiredDate?: string;
  notes?: string;
}) {
  const response = await fetch(`${API_URL}/api/linen`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  return parseResponse<{
    success: boolean;
    message: string;
    request: LinenRequest;
  }>(response);
}

export async function getRequests(user?: string) {
  const query = user ? `?user=${encodeURIComponent(user)}` : "";
  const response = await fetch(`${API_URL}/api/linen${query}`);
  return parseResponse<LinenRequest[]>(response);
}

export async function updateRequestStatus(
  id: number,
  status: RequestActionStatus,
) {
  const response = await fetch(`${API_URL}/api/linen/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });

  return parseResponse<{ success: boolean; request: LinenRequest }>(response);
}

export async function getComplaints() {
  const response = await fetch(`${API_URL}/api/complaints`);
  return parseResponse<Complaint[]>(response);
}

export async function createComplaint(input: {
  user: string;
  userId?: string;
  roomNo: string;
  item: string;
  quantity: number;
  location?: string;
  description: string;
}) {
  const response = await fetch(`${API_URL}/api/complaints`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  return parseResponse<{
    success: boolean;
    message: string;
    complaint: Complaint;
  }>(response);
}

export async function sendComplaintResponse(
  id: number,
  responseMessage: string,
) {
  const response = await fetch(`${API_URL}/api/complaints/${id}/response`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ responseMessage }),
  });

  return parseResponse<{ success: boolean; complaint: Complaint }>(response);
}

export async function getFeedback() {
  const response = await fetch(`${API_URL}/api/feedback`);
  return parseResponse<Feedback[]>(response);
}

export async function createFeedback(input: {
  user: string;
  userId?: string;
  rating: number;
  comments?: string;
}) {
  const response = await fetch(`${API_URL}/api/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  return parseResponse<{
    success: boolean;
    message: string;
    feedback: Feedback;
  }>(response);
}

export function subscribeToRequests(
  onRequests: (requests: LinenRequest[]) => void,
  onError: (message: string) => void,
) {
  const events = new EventSource(`${API_URL}/api/linen/events`);

  events.addEventListener("requests", (event) => {
    onRequests(JSON.parse(event.data) as LinenRequest[]);
  });

  events.addEventListener("error", () => {
    onError("Live request updates are unavailable. Use refresh to reload.");
  });

  return () => events.close();
}

export function subscribeToComplaints(
  onComplaints: (complaints: Complaint[]) => void,
  onError: (message: string) => void,
) {
  const events = new EventSource(`${API_URL}/api/complaints/events`);

  events.addEventListener("complaints", (event) => {
    onComplaints(JSON.parse(event.data) as Complaint[]);
  });

  events.addEventListener("error", () => {
    onError("Live complaint updates are unavailable. Use refresh to reload.");
  });

  return () => events.close();
}

export function subscribeToFeedback(
  onFeedback: (feedback: Feedback[]) => void,
  onError: (message: string) => void,
) {
  const events = new EventSource(`${API_URL}/api/feedback/events`);

  events.addEventListener("feedback", (event) => {
    onFeedback(JSON.parse(event.data) as Feedback[]);
  });

  events.addEventListener("error", () => {
    onError("Live feedback updates are unavailable. Use refresh to reload.");
  });

  return () => events.close();
}
