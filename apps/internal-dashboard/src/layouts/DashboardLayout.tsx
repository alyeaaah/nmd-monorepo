import React from "react";
import { Layout } from "antd";
import { Link, Outlet, useLocation } from "react-router-dom";
import { DEFAULT_TOP_NAV_ITEMS, TopNavbar } from "@repo/ui";
import { SideMenuNavbar } from "../components/SideMenuNavbar";
import { useAuthSession } from "../hooks/useAuth";

const { Sider, Content } = Layout;

export function DashboardLayout() {
  const location = useLocation();
  const { user, signOut } = useAuthSession();

  const handleSignOut = () => {
    signOut();
    window.location.href = "/auth/login";
  };

  return (
    <Layout style={{ minHeight: "100vh" }}>
      <TopNavbar
        logo={<Link to="/">MyCompany</Link>}
        items={DEFAULT_TOP_NAV_ITEMS}
        activeKey={location.pathname}
        renderLink={(item, children) => <Link to={item.url ?? item.href ?? item.key}>{children}</Link>}
        user={user ? { name: user.name, avatarUrl: user.avatarUrl ?? undefined } : undefined}
        onSignIn={() => {
          window.location.href = "/auth/login";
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
    </Layout>
  );
}

export default DashboardLayout;
