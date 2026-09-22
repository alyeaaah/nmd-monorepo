import React from "react";
import { Layout } from "antd";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { TopNavbar, type TopNavbarItem } from "@repo/ui";
import { useSession, type SessionUser } from "@repo/auth";
import { SideMenuNavbar } from "../components/SideMenuNavbar";

const { Sider, Content } = Layout;

const TOP_ITEMS: TopNavbarItem[] = [
  { key: "/overview", label: "Overview" },
  { key: "/users", label: "Users" }
];

// This app owns the actual API call, same contract as public-site's
// SiteNavbar.tsx — @repo/auth stays generic.
async function fetchCurrentUser(token: string): Promise<SessionUser | null> {
  const res = await fetch(`${import.meta.env.VITE_API_URL}/me`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) return null;
  return res.json();
}

export function DashboardLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useSession({ fetchCurrentUser });

  return (
    <Layout style={{ minHeight: "100vh" }}>
      <TopNavbar
        logo={<Link to="/">Internal Dashboard</Link>}
        items={TOP_ITEMS}
        activeKey={location.pathname}
        renderLink={(item, children) => <Link to={item.key}>{children}</Link>}
        user={user ? { name: user.name, avatarUrl: user.avatarUrl } : undefined}
        onSignIn={() => navigate("/login")}
        onSignOut={signOut}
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
