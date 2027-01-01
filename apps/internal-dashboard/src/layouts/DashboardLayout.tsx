import { Button } from "@repo/ui/button";
import { useEffect, useState } from "react";
import { MenuOutlined } from "@ant-design/icons";
import { Drawer, Layout } from "antd";
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { SiteFooter, TopNavbar, buildDefaultTopNavItems } from "@repo/ui";
import {
  ViteIconLogo,
  ViteIconLogoUrl,
} from "@repo/ui/assets/icons-vite";
import { SideMenuNavbar } from "../components/SideMenuNavbar";
import { useQueryClient } from "@tanstack/react-query";
import { useCatalogVisibility } from "../hooks/catalog/visibility";
import { useAuthSession } from "../hooks/useAuth";
import { env } from "../config/env";
import { publicLoginUrl } from "../lib/authRedirect";

const { Sider, Content } = Layout;

export function DashboardLayout() {
  const location = useLocation();
  const catalog = useCatalogVisibility();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!catalog.visible) {
      void queryClient.cancelQueries({ predicate: query => {
        const key = query.queryKey[0] as { api?: string } | undefined;
        return ["products", "product-categories", "dosage-forms"].includes(key?.api ?? "");
      } });
    }
  }, [catalog.visible, queryClient]);
  const { user, can } = useAuthSession();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [location.key]);

  return (
    <Layout style={{ minHeight: "100vh" }}>
      <TopNavbar
        publicUrl={env.PUBLIC_URL}
        items={buildDefaultTopNavItems(env.PUBLIC_URL).filter(item => item.key !== "/products" || catalog.visible)}
        logo={
          <Link
            to={env.PUBLIC_URL}
            style={{ display: "inline-flex", alignItems: "center" }}
            className="flex w-auto"
            aria-label="NMDC Feed home"
          >
            <ViteIconLogo
              className="!max-h-12 w-auto object-contain"
              height={"100%"}
            />
          </Link>
        }
        activeKey={location.pathname}
        renderLink={(item, children) => (
          <Link to={item.url ?? item.href ?? item.key}>{children}</Link>
        )}
        user={
          user
            ? { name: user.name, avatarUrl: user.avatarUrl ?? undefined }
            : undefined
        }
        onSignIn={() => {
          window.location.href = publicLoginUrl();
        }}
        onPortalClick={() => {
          // DASHBOARD_URL may be a bare origin (single-origin deploy behind the
          // public site): always land on the app root under its /dashboard/ base.
          window.location.href = new URL(
            "/dashboard/",
            env.DASHBOARD_URL,
          ).toString();
        }}
      />
      <Layout>
        <Sider width={220} theme="light" className="!hidden lg:!block">
          <SideMenuNavbar />
        </Sider>
        <Layout className="min-w-0">
          <div className="flex items-center border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
            <Button
              variant="outline"
              size="lg"
              shape="round"
              className="font-sans !font-bold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
              aria-label="Open dashboard navigation"
              icon={<MenuOutlined />}
              onClick={() => setMobileMenuOpen(true)}
            >
              Menu
            </Button>
          </div>
          <Content className="min-w-0 !p-4 sm:!p-6">
            <Outlet />
          </Content>
        </Layout>
      </Layout>
      <Drawer
        open={mobileMenuOpen}
        placement="left"
        title="Dashboard navigation"
        width="min(86vw, 300px)"
        styles={{ body: { padding: 0 } }}
        onClose={() => setMobileMenuOpen(false)}
      >
        <SideMenuNavbar onNavigate={() => setMobileMenuOpen(false)} />
      </Drawer>
      {user?.roles.includes("nmd_access") ? (
        <SiteFooter
          logoSrc={ViteIconLogoUrl}
          baseUrl={new URL(env.PUBLIC_URL).origin}
          showProducts={catalog.visible}
        />
      ) : null}
    </Layout>
  );
}

export default DashboardLayout;
