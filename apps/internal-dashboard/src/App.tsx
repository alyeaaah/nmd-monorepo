import { useEffect } from "react";
import { Routes, Route, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { DashboardLayout } from "./layouts/DashboardLayout";
import { Alert, Button, message, Spin, Typography } from "antd";
import { NotFoundPage } from "@repo/ui/not-found";
import { useAuthSession } from "./hooks/useAuth";

const { Title } = Typography;

function OverviewPage() {
  return <Title level={2}>Overview</Title>;
}

function UsersPage() {
  return <Title level={2}>Users</Title>;
}

function PublicLoginRedirect() {
  const location = useLocation();

  useEffect(() => {
    const nextPath = location.pathname === "/" ? "/dashboard" : `/dashboard${location.pathname}`;
    const loginUrl = new URL("http://localhost:5173/auth/login");
    loginUrl.searchParams.set("next", nextPath);
    message.warning("Please sign in to continue.");
    window.location.replace(loginUrl.toString());
  }, [location.pathname]);

  return (
    <div className="route-loader">
      <Spin size="large" />
    </div>
  );
}

function PrivateRoute() {
  const { status, isLoading } = useAuthSession();

  if (isLoading || status === "loading") {
    return (
      <div className="route-loader">
        <Spin size="large" />
      </div>
    );
  }

  if (status !== "authenticated") {
    return <PublicLoginRedirect />;
  }

  return <Outlet />;
}

function DashboardNotFoundPage() {
  const navigate = useNavigate();

  return (
    <NotFoundPage
      title="Dashboard page not found"
      description="The dashboard page you are looking for does not exist or has been moved."
      action={
        <Button type="primary" onClick={() => navigate("/overview")}>
          Back to dashboard
        </Button>
      }
    />
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<PrivateRoute />}>
        <Route element={<DashboardLayout />}>
          <Route index element={<Navigate to="/overview" replace />} />
          <Route path="/overview" element={<OverviewPage />} />
          <Route path="/users" element={<UsersPage />} />
        </Route>
      </Route>
      <Route path="*" element={<DashboardNotFoundPage />} />
    </Routes>
  );
}
