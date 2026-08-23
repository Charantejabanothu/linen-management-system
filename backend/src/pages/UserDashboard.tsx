import { FormEvent, useEffect, useState } from "react";
import { createRequest, getRequests, LinenRequest } from "../api";

function UserDashboard() {
  const savedUserName = sessionStorage.getItem("userName") || "";
  const [user, setUser] = useState(savedUserName);
  const [roomNo, setRoomNo] = useState("");
  const [item, setItem] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [requests, setRequests] = useState<LinenRequest[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadUserRequests = async (userName: string) => {
    if (!userName.trim()) {
      setRequests([]);
      return;
    }

    setRequests(await getRequests(userName.trim()));
  };

  const sendRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setMessage("");

    try {
      const result = await createRequest({ user, roomNo, item, quantity });
      setMessage(result.message);
      setRoomNo("");
      setItem("");
      setQuantity(1);
      await loadUserRequests(user);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not send request",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const findRequests = async () => {
    setError("");
    setMessage("");

    try {
      await loadUserRequests(user);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load requests",
      );
    }
  };

  useEffect(() => {
    if (savedUserName) {
      void loadUserRequests(savedUserName);
    }
  }, [savedUserName]);

  return (
    <section>
      <div className="section-heading">
        <div>
          <p className="eyebrow">User dashboard</p>
          <h2>Raise a linen request</h2>
        </div>
        <button className="secondary" type="button" onClick={findRequests}>
          View my requests
        </button>
      </div>

      <form className="request-form card" onSubmit={sendRequest}>
        <label>
          Your name
          <input
            value={user}
            onChange={(event) => setUser(event.target.value)}
            placeholder="Enter your name"
            readOnly={Boolean(savedUserName)}
            required
          />
        </label>
        <label>
          Room number
          <input
            value={roomNo}
            onChange={(event) => setRoomNo(event.target.value)}
            placeholder="e.g. 203"
            required
          />
        </label>
        <label>
          Linen item
          <input
            value={item}
            onChange={(event) => setItem(event.target.value)}
            placeholder="e.g. Bedsheet"
            required
          />
        </label>
        <label>
          Quantity
          <input
            type="number"
            min="1"
            value={quantity}
            onChange={(event) => setQuantity(Number(event.target.value))}
            required
          />
        </label>
        <button type="submit" disabled={submitting}>
          {submitting ? "Sending..." : "Send request"}
        </button>
      </form>

      {message && <p className="notice success">{message}</p>}
      {error && <p className="notice error">{error}</p>}

      {requests.length > 0 && (
        <div className="request-list">
          <h3>My requests</h3>
          {requests.map((request) => (
            <article className="card request-card" key={request.id}>
              <div>
                <strong>{request.item}</strong>
                <p>
                  Room {request.roomNo || "N/A"} | Quantity: {request.quantity}
                </p>
              </div>
              <span className={`status ${request.status.toLowerCase()}`}>
                {request.status}
              </span>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default UserDashboard;
