import { useEffect } from "react";
import { Routes, Route, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { DashboardLayout } from "./layouts/DashboardLayout";
import { Alert, Button, message, Spin } from "antd";
import { NotFoundPage } from "@repo/ui/not-found";
import { useAuthSession } from "./hooks/useAuth";
import type { PermissionCode } from "@repo/shared-schema/v1/permissions";
import {
  dashboardChildRoutes,
  dashboardRoutes,
  firstAccessibleDashboardPath
} from "./routes/dashboardRoutes";
import { env } from "./config/env";

function localDashboardReturnPath(location: ReturnType<typeof useLocation>) {
  const path = location.pathname === "/" ? "" : location.pathname;
  return `/dashboard${path}${location.search}${location.hash}`;
}

function PublicLoginRedirect() {
  const location = useLocation();

  useEffect(() => {
    const loginUrl = new URL("/auth/login", env.VITE_PUBLIC_URL);
    loginUrl.searchParams.set("next", localDashboardReturnPath(location));
    message.warning("Please sign in to continue.");
    window.location.replace(loginUrl.toString());
  }, [location]);

  return (
    <div className="route-loader">
      <Spin size="large" />
    </div>
  );
}

function PrivateRoute() {
  const { status, isLoading, isError } = useAuthSession();

  if (isLoading || status === "loading") {
    return (
      <div className="route-loader">
        <Spin size="large" />
      </div>
    );
  }

  if (isError || status === "error") {
    return (
      <div style={{ padding: 24 }}>
        <Alert
          type="error"
          showIcon
          message="Session check failed"
          description="We could not verify your dashboard session. Please try again."
        />
      </div>
    );
  }

  if (status !== "authenticated") {
    return <PublicLoginRedirect />;
  }

  return <Outlet />;
}

function PermissionRoute({ permissions }: { permissions: readonly PermissionCode[] }) {
  const { can, isLoading, status } = useAuthSession();

  if (isLoading || status === "loading") {
    return (
      <div className="route-loader">
        <Spin size="large" />
      </div>
    );
  }

  if (!permissions.every((permission) => can(permission))) {
    return <ForbiddenPage />;
  }

  return <Outlet />;
}

function DashboardIndexRoute() {
  const { can, isLoading, status } = useAuthSession();

  if (isLoading || status === "loading") {
    return (
      <div className="route-loader">
        <Spin size="large" />
      </div>
    );
  }

  const firstPath = firstAccessibleDashboardPath(can);
  if (!firstPath) return <NoAccessPage />;

  return <Navigate to={firstPath} replace />;
}

function ForbiddenPage() {
  const { can } = useAuthSession();
  const navigate = useNavigate();
  const firstPath = firstAccessibleDashboardPath(can);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Alert
        type="warning"
        showIcon
        message="Forbidden"
        description="You are signed in, but this area is not available to your role."
      />
      {firstPath ? (
        <Button type="primary" onClick={() => navigate(firstPath)}>
          Go to first available page
        </Button>
      ) : null}
    </div>
  );
}

function NoAccessPage() {
  const { signOut } = useAuthSession();

  const handleLogout = () => {
    signOut();
    window.location.href = new URL("/auth/login", env.VITE_PUBLIC_URL).toString();
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Alert
        type="warning"
        showIcon
        message="No dashboard access"
        description="Your account is signed in, but no dashboard modules are available to your role."
      />
      <Button type="primary" onClick={handleLogout}>
        Logout
      </Button>
    </div>
  );
}

function DashboardNotFoundPage() {
  const navigate = useNavigate();
  const { can } = useAuthSession();
  const firstPath = firstAccessibleDashboardPath(can);

  return (
    <NotFoundPage
      title="Dashboard page not found"
      description="The dashboard page you are looking for does not exist or has been moved."
      action={
        <Button type="primary" onClick={() => navigate(firstPath ?? "/no-access")}>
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
          <Route index element={<DashboardIndexRoute />} />
          {dashboardRoutes.map((route) => (
            <Route
              key={route.path}
              element={<PermissionRoute permissions={[route.permission]} />}
            >
              <Route path={route.path} element={route.element} />
            </Route>
          ))}
          {dashboardChildRoutes.map((route) => (
            <Route
              key={route.path}
              element={<PermissionRoute permissions={route.permissions} />}
            >
              <Route path={route.path} element={route.element} />
            </Route>
          ))}
          <Route path="/forbidden" element={<ForbiddenPage />} />
          <Route path="/no-access" element={<NoAccessPage />} />
        </Route>
        <Route path="*" element={<DashboardNotFoundPage />} />
      </Route>
    </Routes>
  );
}
