import { useCallback, useEffect, useState } from "react";
import {
  getRequests,
  LinenRequest,
  RequestActionStatus,
  subscribeToRequests,
  updateRequestStatus,
} from "../api";

const statuses: RequestActionStatus[] = [
  "Accepted",
  "Rejected",
  "Issued",
  "Received",
];

function AdminDashboard() {
  const [requests, setRequests] = useState<LinenRequest[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadRequests = useCallback(async () => {
    setError("");
    setLoading(true);

    try {
      setRequests(await getRequests());
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load requests",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    return subscribeToRequests(
      (liveRequests) => {
        setRequests(liveRequests);
        setLoading(false);
      },
      (message) => setError(message),
    );
  }, []);

  const changeStatus = async (id: number, status: RequestActionStatus) => {
    setError("");
    setUpdatingId(id);

    try {
      const result = await updateRequestStatus(id, status);
      setRequests((current) =>
        current.map((request) =>
          request.id === id ? result.request : request,
        ),
      );
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Could not update request",
      );
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <section>
      <div className="section-heading">
        <div>
          <p className="eyebrow">Admin dashboard</p>
          <h2>Manage linen requests</h2>
        </div>
        <button className="secondary" type="button" onClick={loadRequests}>
          Refresh
        </button>
      </div>

      {error && <p className="notice error">{error}</p>}
      {loading && <p>Loading requests...</p>}
      {!loading && requests.length === 0 && (
        <div className="card empty-state">No linen requests have been raised.</div>
      )}

      <div className="request-list">
        {requests.map((request) => {
          const selectedStatus = statuses.includes(
            request.status as RequestActionStatus,
          )
            ? (request.status as RequestActionStatus)
            : "Accepted";

          return (
            <article className="card admin-request" key={request.id}>
              <div>
                <p className="request-id">Request #{request.id}</p>
                <h3>{request.item}</h3>
                <p>
                  {request.user} requested {request.quantity} for room{" "}
                  {request.roomNo || "N/A"}
                </p>
                <p>Current status: {request.status}</p>
              </div>
              <label>
                Status
                <select
                  value={selectedStatus}
                  disabled={updatingId === request.id}
                  onChange={(event) =>
                    void changeStatus(
                      request.id,
                      event.target.value as RequestActionStatus,
                    )
                  }
                >
                  {statuses.map((status) => (
                    <option value={status} key={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default AdminDashboard;
