import React from "react";
import { Layout } from "antd";
import { Link, Outlet, useLocation } from "react-router-dom";
import { SiteFooter, TopNavbar } from "@repo/ui";
import { ViteIconLogo } from "@repo/ui/assets/icons-vite";
import { SideMenuNavbar } from "../components/SideMenuNavbar";
import { useAuthSession } from "../hooks/useAuth";
import { env } from "../config/env";
import { publicLoginUrl } from "../lib/authRedirect";

const { Sider, Content } = Layout;

export function DashboardLayout() {
  const location = useLocation();
  const { user, signOut } = useAuthSession();

  const handleSignOut = () => {
    signOut();
    window.location.href = publicLoginUrl("", { resetSession: true });
  };

  return (
    <Layout style={{ minHeight: "100vh" }}>
      <TopNavbar
        publicUrl={env.PUBLIC_URL}
        logo={
          <Link to="/" style={{ display: "inline-flex", alignItems: "center" }} className="flex w-auto" aria-label="Dexa Nigeria home">
            <ViteIconLogo className="!max-h-12 w-auto object-contain" height={"100%"} />
          </Link>
        }
        activeKey={location.pathname}
        renderLink={(item, children) => <Link to={item.url ?? item.href ?? item.key}>{children}</Link>}
        user={user ? { name: user.name, avatarUrl: user.avatarUrl ?? undefined } : undefined}
        onSignIn={() => {
          window.location.href = publicLoginUrl();
        }}
        onSignOut={handleSignOut}
      />
      <Layout>
        <Sider width={220} theme="light">
          <SideMenuNavbar />
        </Sider>
        <Content style={{ padding: 24 }}>
          <Outlet />
        </Content>
      </Layout>
      <SiteFooter />
    </Layout>
  );
}

export default DashboardLayout;
