import { Button } from "@repo/ui/button";
import { useEffect, useRef, type ReactNode } from "react";
import {
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { DashboardLayout } from "./layouts/DashboardLayout";
import { Alert, message, Spin } from "antd";
import { NotFoundPage } from "@repo/ui/not-found";
import { CatalogVisibilityProvider, useCatalogVisibility } from "./hooks/catalog/visibility";
import { useAuthSession } from "./hooks/useAuth";
import type { PermissionCode } from "@repo/shared-schema/v1/permissions";
import {
  dashboardChildRoutes,
  dashboardRoutes,
  firstAccessibleDashboardPath,
} from "./routes/dashboardRoutes";
import {
  localDashboardReturnPath,
  publicLoginUrl,
  redirectToPublicLogin,
} from "./lib/authRedirect";
import { SessionHandoffPage } from "./pages/SessionHandoffPage";
import { VerificationRequired } from "./components/VerificationRequired";

function PublicLoginRedirect() {
  const location = useLocation();

  useEffect(() => {
    message.warning("Please sign in to continue.");
    redirectToPublicLogin(localDashboardReturnPath(location));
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
    return <PublicLoginRedirect />;
  }

  if (status !== "authenticated") {
    return <PublicLoginRedirect />;
  }

  return <CatalogVisibilityProvider><Outlet /></CatalogVisibilityProvider>;
}

function PermissionRoute({
  permissions,
}: {
  permissions: readonly PermissionCode[];
}) {
  const { can, awaitsVerification, nmdVerificationStatus, isLoading, status } =
    useAuthSession();

  if (isLoading || status === "loading") {
    return (
      <div className="route-loader">
        <Spin size="large" />
      </div>
    );
  }

  const missing = permissions.filter((permission) => !can(permission));
  if (missing.length > 0) {
    // Granted by the role, withheld until professional access is approved.
    if (missing.every((permission) => awaitsVerification(permission))) {
      return <VerificationRequired status={nmdVerificationStatus} />;
    }
    return <ForbiddenPage />;
  }

  return <Outlet />;
}

function AdministratorRoute() {
  const { isAdministrator } = useAuthSession();
  return isAdministrator ? <Outlet /> : <ForbiddenPage />;
}

function CatalogRoute({ children, preserve = false }: { children: ReactNode; preserve?: boolean }) {
  const visibility = useCatalogVisibility();
  const location = useLocation();
  const admittedPath = useRef<string | null>(null);
  // Remember only the previously admitted edit in this tab. A new direct URL
  // while hidden must not instantiate a product form or start product reads.
  useEffect(() => {
    if (visibility.visible) admittedPath.current = location.pathname;
  }, [visibility.visible, location.pathname]);
  if (visibility.visible || (preserve && admittedPath.current === location.pathname)) {
    return <>{children}</>;
  }
  if (visibility.isLoading) return <div className="route-loader"><Spin /></div>;
  return <Alert type="info" showIcon message="Catalog unavailable" description={<div className="grid gap-3"><p className="m-0">Products are hidden or the site setting could not be loaded.</p><Button className="w-fit" onClick={() => void visibility.refetch()}>Check again</Button></div>} />;
}

function DashboardIndexRoute() {
  const { can, isAdministrator, isLoading, status } = useAuthSession();
  const { visible: showProducts } = useCatalogVisibility();

  if (isLoading || status === "loading") {
    return (
      <div className="route-loader">
        <Spin size="large" />
      </div>
    );
  }

  const firstPath = firstAccessibleDashboardPath(can, isAdministrator, showProducts);
  if (!firstPath) return <NoAccessPage />;

  return <Navigate to={firstPath} replace />;
}

function ForbiddenPage() {
  const { can, isAdministrator } = useAuthSession();
  const { visible: showProducts } = useCatalogVisibility();
  const navigate = useNavigate();
  const firstPath = firstAccessibleDashboardPath(can, isAdministrator, showProducts);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Alert
        type="warning"
        showIcon
        message="Forbidden"
        description="You are signed in, but this area is not available to your role."
      />
      {firstPath ? (
        <Button
          variant="primary"
          size="lg"
          shape="round"
          className="font-sans !font-bold text-body-md !px-4 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
          onClick={() => navigate(firstPath)}
        >
          Go to first available page
        </Button>
      ) : null}
    </div>
  );
}

function NoAccessPage() {
  const { signOut } = useAuthSession();

  const handleLogout = async () => {
    await signOut().catch(() => undefined);
    window.location.href = publicLoginUrl(undefined, { resetSession: true });
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Alert
        type="warning"
        showIcon
        message="No dashboard access"
        description="Your account is signed in, but no dashboard modules are available to your role."
      />
      <Button
        variant="primary"
        size="lg"
        shape="round"
        className="font-sans !font-bold text-body-md !px-4 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
        onClick={handleLogout}
      >
        Logout
      </Button>
    </div>
  );
}

function DashboardNotFoundPage() {
  const navigate = useNavigate();
  const { can, isAdministrator } = useAuthSession();
  const { visible: showProducts } = useCatalogVisibility();
  const firstPath = firstAccessibleDashboardPath(can, isAdministrator, showProducts);

  return (
    <NotFoundPage
      title="Dashboard page not found"
      description="The dashboard page you are looking for does not exist or has been moved."
      action={
        <Button
          variant="primary"
          size="lg"
          shape="round"
          className="font-sans !font-bold text-body-md !px-4 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
          onClick={() => navigate(firstPath ?? "/no-access")}
        >
          Back to dashboard
        </Button>
      }
    />
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/session" element={<SessionHandoffPage />} />
      <Route element={<PrivateRoute />}>
        <Route element={<DashboardLayout />}>
          <Route index element={<DashboardIndexRoute />} />
          {dashboardRoutes.map((route) => (
            <Route
              key={route.path}
              element={"adminOnly" in route && route.adminOnly ? <AdministratorRoute /> : <PermissionRoute permissions={route.path === "/media" ? ["news.view", route.permission] : [route.permission]} />}
            >
              <Route path={route.path} element={route.group === "Product Management" ? <CatalogRoute>{route.element}</CatalogRoute> : route.element} />
            </Route>
          ))}
          {dashboardChildRoutes.map((route) => (
            <Route
              key={route.path}
              element={<PermissionRoute permissions={route.permissions} />}
            >
              <Route path={route.path} element={route.parentPath === "/products" || route.parentPath === "/product-categories" ? <CatalogRoute preserve>{route.element}</CatalogRoute> : route.element} />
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
