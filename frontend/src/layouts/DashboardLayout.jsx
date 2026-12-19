import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Box, Toolbar, useMediaQuery, useTheme } from "@mui/material";
import Topbar from "../components/layout/Topbar";
import Sidebar from "../components/layout/Sidebar";
import MobileBottomNav from "../components/layout/MobileBottomNav";
import AppSplashScreen from "../components/common/AppSplashScreen";
import IdleTimeoutProvider from "../components/common/IdleTimeoutProvider";
import AppFooter from "../components/layout/AppFooter";
import OwnerAnnouncements from "../components/common/OwnerAnnouncements";
import useAuth from "../hooks/useAuth";
import useThemeMode from "../hooks/useThemeMode";
import { appleTokens } from "../themes/appleTokens";

const DRAWER_WIDTH = 220;
const COLLAPSED_DRAWER_WIDTH = 60;

const DashboardLayout = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const [collapsed, setCollapsed] = useState(false);

  const { user, showSplash, dismissSplash } = useAuth();
  const { isDark } = useThemeMode();
  const tk = appleTokens(isDark);

  const handleToggleSidebar = () => {
    setCollapsed((prev) => !prev);
  };

  const currentDrawerWidth = collapsed ? COLLAPSED_DRAWER_WIDTH : DRAWER_WIDTH;

  return (
    <IdleTimeoutProvider>
      <Box
        sx={{
          display: "flex",
          minHeight: "100vh",
          bgcolor: tk.page,
        }}
      >
        {showSplash && user && (
          <AppSplashScreen user={user} onComplete={dismissSplash} />
        )}

        <Topbar onMenuClick={handleToggleSidebar} />

        <Sidebar drawerWidth={currentDrawerWidth} collapsed={collapsed} />

        <Box
          sx={{
            flexGrow: 1,
            width: 0,
            display: "flex",
            flexDirection: "column",
            minHeight: "100vh",
            pb: { xs: 11, md: 0 },
          }}
        >
          <Box
            component="main"
            sx={{
              flexGrow: 1,
              px: { xs: 2, sm: 3, md: 3.5 },
              py: { xs: 2, sm: 2.5 },
              pb: { xs: 3, md: 4 },
            }}
          >
            <Toolbar sx={{ minHeight: "60px !important" }} />
            <OwnerAnnouncements />
            <Outlet />
          </Box>
          <AppFooter />
        </Box>

        {isMobile && <MobileBottomNav />}
      </Box>
    </IdleTimeoutProvider>
  );
};

export default DashboardLayout;
