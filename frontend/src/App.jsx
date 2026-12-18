import React, { useState, useEffect } from "react";
import { Routes, Route, Link, useLocation } from "react-router-dom";
import {
  Box,
  Drawer,
  AppBar,
  Toolbar,
  Typography,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  CssBaseline,
  Container,
  CircularProgress,
  Alert,
  Button,
} from "@mui/material";
import DashboardIcon from "@mui/icons-material/Dashboard";
import PersonIcon from "@mui/icons-material/Person";
import StorageIcon from "@mui/icons-material/Storage";
import SettingsIcon from "@mui/icons-material/Settings";
import TaskIcon from "@mui/icons-material/Task";
import MonitorHeartIcon from "@mui/icons-material/MonitorHeart";
import LocalHospitalIcon from "@mui/icons-material/LocalHospital";
import LogoutIcon from "@mui/icons-material/Logout";

import Dashboard from "./components/Dashboard";
import PatientInfo from "./components/PatientInfo";
import FileTransferHistory from "./components/FileTransferHistory";
import SystemStatus from "./components/SystemStatus";
import Tasks from "./components/Tasks";
import Settings from "./components/Settings";
import CartOverview from "./components/CartOverview";
import CartDetail from "./components/CartDetail";
import Login from "./components/Login";
import { API_BASE_URL, authAPI } from "./services/api";

const drawerWidth = 240;

const menuItems = [
  { text: "Dashboard", icon: <DashboardIcon />, path: "/" },
  { text: "All Carts", icon: <LocalHospitalIcon />, path: "/carts" },
];

function App() {
  const location = useLocation();
  const [apiConnected, setApiConnected] = useState(true);
  const [loading, setLoading] = useState(true);
  // Signed-in user: undefined while checking, null when signed out
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    authAPI
      .me()
      .then((result) => setUser(result.username))
      .catch(() => setUser(null));
    // Any API call answered "Not signed in" (e.g. the session expired) shows the sign-in page
    const handleSignedOut = () => setUser(null);
    window.addEventListener("auth:signed-out", handleSignedOut);
    return () => window.removeEventListener("auth:signed-out", handleSignedOut);
  }, []);

  const handleLogout = async () => {
    try {
      await authAPI.logout();
    } finally {
      setUser(null);
    }
  };

  // Track selected cart for single-cart views
  const [selectedCart, setSelectedCart] = useState(
    localStorage.getItem("selectedCart") || null,
  );

  useEffect(() => {
    // Check API connection (check monitoring backend)
    const checkConnection = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/health`);
        if (response.ok) {
          const data = await response.json();
          setApiConnected(
            data.status === "healthy" || data.status === "warning",
          );
        } else {
          setApiConnected(false);
        }
      } catch (error) {
        setApiConnected(false);
      } finally {
        setLoading(false);
      }
    };

    checkConnection();
  }, []);

  // Save selected cart to localStorage
  useEffect(() => {
    if (selectedCart) {
      localStorage.setItem("selectedCart", selectedCart);
    }
  }, [selectedCart]);

  if (user === undefined) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <CssBaseline />
        <CircularProgress />
      </Box>
    );
  }
  if (user === null) {
    return <Login onLogin={setUser} />;
  }

  return (
    <Box sx={{ display: "flex" }}>
      <CssBaseline />
      <AppBar
        position="fixed"
        sx={{ zIndex: (theme) => theme.zIndex.drawer + 1 }}
      >
        <Toolbar>
          <Typography variant="h6" noWrap component="div">
            I2CU-ADAPT Monitoring Dashboard
          </Typography>
          <Box sx={{ flexGrow: 1 }} />
          {!loading && (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                mr: 2,
              }}
            >
              <Box
                sx={{
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  bgcolor: apiConnected ? "success.main" : "error.main",
                }}
              />
              <Typography variant="body2">
                {apiConnected ? "Connected" : "Disconnected"}
              </Typography>
            </Box>
          )}
          <Typography variant="body2" sx={{ mr: 1 }}>
            {user}
          </Typography>
          <Button color="inherit" startIcon={<LogoutIcon />} onClick={handleLogout}>
            Sign out
          </Button>
        </Toolbar>
      </AppBar>
      <Drawer
        variant="permanent"
        sx={{
          width: drawerWidth,
          flexShrink: 0,
          "& .MuiDrawer-paper": {
            width: drawerWidth,
            boxSizing: "border-box",
          },
        }}
      >
        <Toolbar />
        <Box sx={{ overflow: "auto" }}>
          <List>
            {menuItems.map((item) => (
              <ListItem key={item.text} disablePadding>
                <ListItemButton
                  component={Link}
                  to={item.path}
                  selected={location.pathname === item.path}
                >
                  <ListItemIcon>{item.icon}</ListItemIcon>
                  <ListItemText primary={item.text} />
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        </Box>
      </Drawer>
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          bgcolor: "background.default",
          p: 3,
          minHeight: "100vh",
        }}
      >
        <Toolbar />
        {!apiConnected && (
          <Alert severity="error" sx={{ mb: 2 }}>
            Cannot connect to API. Please ensure the API service is running on{" "}
            {API_BASE_URL}
          </Alert>
        )}
        <Container maxWidth="xl">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route
              path="/carts"
              element={<CartOverview onSelectCart={setSelectedCart} />}
            />
            <Route path="/cart/:cartId" element={<CartDetail />} />
            <Route
              path="/status"
              element={
                <SystemStatus
                  selectedCart={selectedCart}
                  setSelectedCart={setSelectedCart}
                />
              }
            />
            <Route
              path="/patient"
              element={
                <PatientInfo
                  selectedCart={selectedCart}
                  setSelectedCart={setSelectedCart}
                />
              }
            />
            <Route
              path="/transfers"
              element={
                <FileTransferHistory
                  selectedCart={selectedCart}
                  setSelectedCart={setSelectedCart}
                />
              }
            />
            <Route
              path="/tasks"
              element={
                <Tasks
                  selectedCart={selectedCart}
                  setSelectedCart={setSelectedCart}
                />
              }
            />
            <Route
              path="/settings"
              element={
                <Settings
                  selectedCart={selectedCart}
                  setSelectedCart={setSelectedCart}
                />
              }
            />
          </Routes>
        </Container>
      </Box>
    </Box>
  );
}

export default App;
