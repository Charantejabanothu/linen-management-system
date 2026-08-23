import type { ReactElement } from "react";
import {
  BrowserRouter,
  NavLink,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import AdminDashboard from "./pages/AdminDashboard";
import LoginPage from "./pages/LoginPage";
import UserDashboard from "./pages/UserDashboard";
import "./styles.css";

type Role = "user" | "admin";

function getSessionRole() {
  const isAuthenticated = sessionStorage.getItem("isAuthenticated") === "true";
  const role = sessionStorage.getItem("userRole");

  if (!isAuthenticated || (role !== "user" && role !== "admin")) {
    return null;
  }

  return role;
}

function ProtectedRoute({
  allowedRole,
  children,
}: {
  allowedRole: Role;
  children: ReactElement;
}) {
  const role = getSessionRole();

  if (!role) {
    return <Navigate to="/" replace />;
  }

  if (role !== allowedRole) {
    return <Navigate to={role === "admin" ? "/admin" : "/user"} replace />;
  }

  return children;
}

function PortalLayout() {
  const navigate = useNavigate();
  const role = getSessionRole();
  const userName = sessionStorage.getItem("userName") || "Signed in";

  const logout = () => {
    sessionStorage.removeItem("isAuthenticated");
    sessionStorage.removeItem("userRole");
    sessionStorage.removeItem("userId");
    sessionStorage.removeItem("userName");
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("userRole");
    localStorage.removeItem("userId");
    localStorage.removeItem("userName");
    navigate("/", { replace: true });
  };

  return (
    <>
      <header className="app-header">
        <div>
          <p className="eyebrow">Linen Management</p>
          <h1>Request Portal</h1>
        </div>
        <div className="header-actions">
          <nav aria-label="Main navigation">
            {role === "user" && <NavLink to="/user">User</NavLink>}
            {role === "admin" && <NavLink to="/admin">Admin</NavLink>}
          </nav>
          <span>{userName}</span>
          <button className="secondary" type="button" onClick={logout}>
            Logout
          </button>
        </div>
      </header>

      <main className="page-shell">
        <Routes>
          <Route
            path="/user"
            element={
              <ProtectedRoute allowedRole="user">
                <UserDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRole="admin">
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
        </Routes>
      </main>
    </>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/user/*" element={<PortalLayout />} />
        <Route path="/admin/*" element={<PortalLayout />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
