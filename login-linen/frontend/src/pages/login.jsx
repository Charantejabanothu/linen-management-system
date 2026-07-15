import { useState } from "react";
import { useNavigate } from "react-router-dom";

const API_URL =
  import.meta.env.VITE_API_URL ||
  `${window.location.protocol}//${window.location.hostname || "localhost"}:5000`;

async function parseResponse(response) {
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Invalid login ID or password");
  }

  return data;
}

function Login() {
  const navigate = useNavigate();
  const [role, setRole] = useState("user");
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (event) => {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const result = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: userId.trim().toUpperCase(),
          password,
          role,
        }),
      }).then(parseResponse);

      localStorage.setItem("isAuthenticated", "true");
      localStorage.setItem("userRole", result.user.role);
      localStorage.setItem("userId", result.user.userId);
      localStorage.setItem("userName", result.user.fullName);
      localStorage.setItem("role", result.user.role);

      navigate(result.user.role === "admin" ? "/admin" : "/user-dashboard");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <form className="login-card" onSubmit={handleLogin}>
        <h1>Linen Management Login</h1>

        <select value={role} onChange={(event) => setRole(event.target.value)}>
          <option value="user">User</option>
          <option value="admin">Admin</option>
        </select>

        <input
          value={userId}
          onChange={(event) => setUserId(event.target.value)}
          placeholder={role === "admin" ? "Admin ID" : "User ID"}
          required
        />

        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Password"
          required
        />

        {message && <p>{message}</p>}

        <button className="login-btn" type="submit" disabled={loading}>
          {loading ? "Checking database..." : "Login"}
        </button>
      </form>
    </div>
  );
}

export default Login;
