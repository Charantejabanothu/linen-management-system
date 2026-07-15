import Header from "./components/Header.tsx";
import Sidebar from "./components/Sidebar.tsx";
import LinenCard from "./components/LinenCard.tsx";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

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

type SessionUser = {
  fullName: string;
  userId: string;
  role: string;
};

export type Page =
  | "home"
  | "assigned"
  | "raise"
  | "requests"
  | "profile"
  | "settings"
  | "signout"
  | "patients"
  | "investigations"
  | "pipeline"
  | "fleet";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const LOGIN_URL = import.meta.env.VITE_LOGIN_URL || "http://127.0.0.1:5173";

function getSessionUser(): SessionUser {
  const params = new URLSearchParams(window.location.search);
  const authenticated = params.get("auth") === "true";
  const queryUserName = params.get("userName");
  const queryUserId = params.get("userId");
  const queryUserRole = params.get("userRole");

  if (authenticated && queryUserId && queryUserRole) {
    localStorage.setItem("isAuthenticated", "true");
    localStorage.setItem("userRole", queryUserRole);
    localStorage.setItem("userId", queryUserId);
    localStorage.setItem("userName", queryUserName || queryUserId);
    window.history.replaceState(null, "", window.location.pathname);
  }

  return {
    fullName:
      localStorage.getItem("userName") ||
      localStorage.getItem("userId") ||
      "Sarah Jenkins",
    userId: localStorage.getItem("userId") || "USER-DEMO",
    role: localStorage.getItem("userRole") || "user",
  };
}

function App() {
  const [currentUser] = useState<SessionUser>(() => getSessionUser());
  const [page, setPage] = useState<Page>("home");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [requestForm, setRequestForm] = useState({
    itemType: "BEDSHEET",
    quantity: 1,
    roomNo: "",
    priority: "Normal",
    location: "Pediatrics",
    desiredDate: "",
    notes: "",
  });
  const [requests, setRequests] = useState<LinenRequest[]>([]);
  const [requestError, setRequestError] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const loadRequests = useCallback(async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/linen?user=${encodeURIComponent(currentUser.fullName)}`,
        { cache: "no-store" },
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not load request history");
      }

      setRequests(data);
      setRequestError("");
    } catch (error) {
      setRequestError(
        error instanceof Error ? error.message : "Could not load request history",
      );
    }
  }, [currentUser.fullName]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const submitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmittingRequest(true);
    setRequestError("");
    setRequestMessage("");

    try {
      const response = await fetch(`${API_URL}/api/linen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user: currentUser.fullName,
          roomNo: requestForm.roomNo,
          item: requestForm.itemType,
          quantity: requestForm.quantity,
          priority: requestForm.priority,
          location: requestForm.location,
          desiredDate: requestForm.desiredDate,
          notes: requestForm.notes,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not submit request");
      }

      setRequestMessage("Request submitted and sent to the admin.");
      setRequestForm({
        itemType: "BEDSHEET",
        quantity: 1,
        roomNo: "",
        priority: "Normal",
        location: requestForm.location,
        desiredDate: "",
        notes: "",
      });
      await loadRequests();
      setPage("requests");
    } catch (error) {
      setRequestError(
        error instanceof Error ? error.message : "Could not submit request",
      );
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("userRole");
    localStorage.removeItem("userId");
    localStorage.removeItem("userName");
    window.location.href = LOGIN_URL;
  };

  return (
    <div className="flex min-h-screen bg-gray-100">
      <Sidebar
        page={page}
        onNavigate={(nextPage) => setPage(nextPage as Page)}
        mobileOpen={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col">
        <Header
          onNavigate={(nextPage) => setPage(nextPage as Page)}
          onToggleSidebar={() => setMobileSidebarOpen((open) => !open)}
        />

        <main className="p-6 lg:p-10">
          <div className="flex justify-between items-start mb-10 gap-6 flex-wrap">
            <div>
              <h1 className="text-4xl lg:text-5xl font-bold text-gray-900">
                Clinical Staff Dashboard
              </h1>
              <p className="text-gray-500 mt-3 text-lg">
                Logged in as {currentUser.fullName} | Role: {currentUser.role}
              </p>
            </div>

            <div className="flex gap-3 flex-wrap">
              <button
                onClick={() => setPage("assigned")}
                className="bg-white border border-gray-200 px-5 py-3 rounded-xl shadow-sm font-medium"
              >
                My Assigned Linens (2)
              </button>
              <button
                onClick={() => setPage("raise")}
                className="bg-white border border-gray-200 px-5 py-3 rounded-xl shadow-sm font-medium"
              >
                Raise New Request
              </button>
              <button
                onClick={() => {
                  setPage("requests");
                  void loadRequests();
                }}
                className="bg-white border border-gray-200 px-5 py-3 rounded-xl shadow-sm font-medium"
              >
                My Requests ({requests.length})
              </button>
            </div>
          </div>

          {page === "home" && (
            <>
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold text-gray-800 tracking-wide">
                  CURRENTLY IN USE
                </h2>
                <span className="bg-gray-200 text-gray-600 px-4 py-2 rounded-full text-sm font-semibold">
                  RFID Tagged Inventory
                </span>
              </div>

              <div className="flex gap-8 flex-wrap">
                <LinenCard type="BEDSHEET" name="Premium Cotton Bedsheet" rfid="RFID-BS-40192" size="Twin XL" wash="14 washes" />
                <LinenCard type="PILLOWCASE" name="Hygienic Blue Pillowcase" rfid="RFID-PC-10294" size="Standard" wash="8 washes" />
              </div>
            </>
          )}

          {page === "assigned" && (
            <section>
              <h2 className="text-2xl font-semibold mb-4">My Assigned Linens</h2>
              <div className="grid gap-6 md:grid-cols-2">
                <LinenCard type="BEDSHEET" name="Premium Cotton Bedsheet" rfid="RFID-BS-40192" size="Twin XL" wash="14 washes" />
                <LinenCard type="PILLOWCASE" name="Hygienic Blue Pillowcase" rfid="RFID-PC-10294" size="Standard" wash="8 washes" />
              </div>
            </section>
          )}

          {page === "raise" && (
            <section>
              <h2 className="text-2xl font-semibold mb-4">Raise New Request</h2>
              <form onSubmit={submitRequest} className="space-y-4 max-w-md">
                <label className="block">
                  <span className="block text-sm text-gray-600">Item Type</span>
                  <select
                    value={requestForm.itemType}
                    onChange={(event) =>
                      setRequestForm({ ...requestForm, itemType: event.target.value })
                    }
                    className="w-full border rounded px-3 py-2"
                  >
                    <option>BEDSHEET</option>
                    <option>PILLOWCASE</option>
                    <option>TOWEL</option>
                    <option>GOWN</option>
                    <option>OTHER</option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-sm text-gray-600">Quantity</span>
                  <input
                    type="number"
                    min={1}
                    value={requestForm.quantity}
                    onChange={(event) =>
                      setRequestForm({
                        ...requestForm,
                        quantity: Number(event.target.value),
                      })
                    }
                    className="w-full border rounded px-3 py-2"
                  />
                </label>

                <label className="block">
                  <span className="block text-sm text-gray-600">Room No.</span>
                  <input
                    required
                    value={requestForm.roomNo}
                    onChange={(event) =>
                      setRequestForm({ ...requestForm, roomNo: event.target.value })
                    }
                    placeholder="e.g. 203"
                    className="w-full border rounded px-3 py-2"
                  />
                </label>

                <label className="block">
                  <span className="block text-sm text-gray-600">Priority</span>
                  <select
                    value={requestForm.priority}
                    onChange={(event) =>
                      setRequestForm({ ...requestForm, priority: event.target.value })
                    }
                    className="w-full border rounded px-3 py-2"
                  >
                    <option>Low</option>
                    <option>Normal</option>
                    <option>High</option>
                    <option>Urgent</option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-sm text-gray-600">Location / Department</span>
                  <input
                    value={requestForm.location}
                    onChange={(event) =>
                      setRequestForm({ ...requestForm, location: event.target.value })
                    }
                    className="w-full border rounded px-3 py-2"
                  />
                </label>

                <label className="block">
                  <span className="block text-sm text-gray-600">Desired Date</span>
                  <input
                    type="date"
                    value={requestForm.desiredDate}
                    onChange={(event) =>
                      setRequestForm({ ...requestForm, desiredDate: event.target.value })
                    }
                    className="w-full border rounded px-3 py-2"
                  />
                </label>

                <label className="block">
                  <span className="block text-sm text-gray-600">Notes</span>
                  <textarea
                    value={requestForm.notes}
                    onChange={(event) =>
                      setRequestForm({ ...requestForm, notes: event.target.value })
                    }
                    className="w-full border rounded px-3 py-2"
                    rows={4}
                  />
                </label>

                <button
                  type="submit"
                  disabled={submittingRequest}
                  className="px-4 py-2 bg-teal-600 text-white rounded disabled:opacity-60"
                >
                  {submittingRequest ? "Submitting..." : "Submit Request"}
                </button>
                {requestError && <p className="text-sm text-red-600">{requestError}</p>}
              </form>
            </section>
          )}

          {page === "requests" && (
            <section>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-2xl font-semibold">My Requests</h2>
                <button
                  onClick={() => void loadRequests()}
                  className="rounded border bg-white px-4 py-2 text-sm"
                >
                  Refresh
                </button>
              </div>
              {requestMessage && (
                <p className="mb-4 rounded bg-green-50 p-3 text-sm text-green-700">
                  {requestMessage}
                </p>
              )}
              {requestError && (
                <p className="mb-4 rounded bg-red-50 p-3 text-sm text-red-700">
                  {requestError}
                </p>
              )}
              <ul className="space-y-3">
                {requests.map((request) => (
                  <li
                    key={request.id}
                    className="flex flex-col gap-2 rounded border bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium">Request #{request.id} - {request.item}</p>
                      <p className="text-sm text-gray-500">
                        Room: {request.roomNo} | Quantity: {request.quantity} | Priority: {request.priority || "Normal"}
                      </p>
                      {(request.location || request.desiredDate || request.notes) && (
                        <p className="text-sm text-gray-500">
                          {[request.location, request.desiredDate, request.notes]
                            .filter(Boolean)
                            .join(" | ")}
                        </p>
                      )}
                    </div>
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-medium">
                      {request.status}
                    </span>
                  </li>
                ))}
                {requests.length === 0 && !requestError && (
                  <li className="rounded border bg-white p-6 text-center text-gray-500">
                    No requests submitted yet.
                  </li>
                )}
              </ul>
            </section>
          )}

          {page === "profile" && (
            <section>
              <h2 className="text-2xl font-semibold mb-4">Profile</h2>
              <div className="bg-white p-6 rounded shadow max-w-lg">
                <p className="text-lg font-medium">{currentUser.fullName}</p>
                <p className="text-sm text-gray-500">Login ID: {currentUser.userId}</p>
                <p className="mt-2 text-sm text-gray-600">Role: {currentUser.role}</p>
              </div>
            </section>
          )}

          {page === "settings" && (
            <section>
              <h2 className="text-2xl font-semibold mb-4">Settings</h2>
              <div className="bg-white p-6 rounded shadow max-w-lg">Application settings will go here.</div>
            </section>
          )}

          {page === "signout" && (
            <section>
              <h2 className="text-2xl font-semibold mb-4">Signed Out</h2>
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

          {page === "patients" && <Placeholder title="Patient Management" />}
          {page === "investigations" && <Placeholder title="Investigations" />}
          {page === "pipeline" && <Placeholder title="Workflow Pipeline" />}
          {page === "fleet" && <Placeholder title="Linen Fleet Grid" />}
        </main>
      </div>
    </div>
  );
}

function Placeholder({ title }: { title: string }) {
  return (
    <section>
      <h2 className="text-2xl font-semibold mb-4">{title}</h2>
      <div className="bg-white p-4 rounded shadow">{title} UI placeholder.</div>
    </section>
  );
}

export default App;
