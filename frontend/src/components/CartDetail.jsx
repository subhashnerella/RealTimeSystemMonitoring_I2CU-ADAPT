import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Box,
  Typography,
  Paper,
  Tabs,
  Tab,
  CircularProgress,
  Alert,
  Button,
  Breadcrumbs,
  Link,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import CartDashboard from "./CartDashboard";
import SystemAlertDialog from "./SystemAlertDialog";
import SystemStatus from "./SystemStatus";
import PatientInfo from "./PatientInfo";
import FileTransferHistory from "./FileTransferHistory";
import Tasks from "./Tasks";
import Settings from "./Settings";
import { monitoringAPI } from "../services/api";

function CartDetail() {
  const { cartId } = useParams();
  const navigate = useNavigate();
  const [cartData, setCartData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tabValue, setTabValue] = useState(0);
  const [alertOpen, setAlertOpen] = useState(false);

  useEffect(() => {
    const fetchCartData = async () => {
      try {
        setLoading(true);
        const [data, folderCleanupData] = await Promise.all([
          monitoringAPI.getCartStatus(cartId),
          monitoringAPI.getCartFolderCleanup(cartId).catch(() => null), // Silently fail if not available
        ]);

        // Transform folder cleanup data to match expected format
        const folderCleanup = folderCleanupData
          ? {
              removed_folders: folderCleanupData.history || [],
              total_attempts: folderCleanupData.total_attempts || 0,
              total_removed: folderCleanupData.total_removed || 0,
              total_failed: folderCleanupData.total_failed || 0,
            }
          : {};

        // Add folder cleanup to cart data
        setCartData({
          ...data,
          folder_cleanup: folderCleanup,
        });
        setError(null);
      } catch (err) {
        // Check if it's a 404 (not found) error
        if (err.response?.status === 404) {
          setError(
            `No data found for cart "${cartId}". This cart may not have sent any data to the system yet.`,
          );
        } else {
          setError(err.message);
        }
      } finally {
        setLoading(false);
      }
    };

    if (cartId) {
      fetchCartData();
    }
  }, [cartId]);

  if (loading && !cartData) {
    return (
      <Box
        display="flex"
        justifyContent="center"
        alignItems="center"
        minHeight="400px"
      >
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    const isNotFound = error.includes("No data found");
    return (
      <Box>
        <Alert severity={isNotFound ? "info" : "error"}>
          {isNotFound ? error : `Error loading cart data: ${error}`}
        </Alert>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate("/carts")}
          sx={{ mt: 2 }}
        >
          Back to All Carts
        </Button>
      </Box>
    );
  }

  // Transform cart data to match component expectations
  const statusData = cartData?.status || {};
  const patientData = cartData?.current_patient || {};
  const transfersData = cartData?.file_transfers || {};
  const tasksData = cartData?.tasks || {};
  const localStorageData = cartData?.local_storage || {};

  // Create a unified data object for components (matching CartDashboard expectations)
  const unifiedData = {
    recording: statusData.recording || {},
    current_patient: patientData.current_patient || {},
    file_transfers: transfersData,
    tasks: tasksData,
    last_updated: statusData._mongodb_timestamp || statusData.last_updated,
    folder_cleanup: statusData.folder_cleanup || {},
    local_storage: localStorageData,
  };

  // Prepare patient data for PatientInfo component
  const patientInfoData = {
    current_patient: patientData.current_patient || {},
    patient_history: patientData.patient_history || [],
    _error: patientData._error, // encrypted and not readable with this dashboard's key
  };

  const handleTabChange = (event, newValue) => {
    setTabValue(newValue);
  };

  return (
    <Box>
      <Breadcrumbs sx={{ mb: 2 }}>
        <Link
          component="button"
          variant="body1"
          onClick={() => navigate("/carts")}
          sx={{ cursor: "pointer" }}
        >
          All Carts
        </Link>
        <Typography color="text.primary">{cartId}</Typography>
      </Breadcrumbs>

      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 2,
          mb: 3,
        }}
      >
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate("/carts")}
        >
          Back
        </Button>
        <Typography variant="h4" sx={{ flexGrow: 1 }}>
          {cartId} - Details
        </Typography>
        <Button
          variant="outlined"
          color="warning"
          startIcon={<NotificationsActiveIcon />}
          onClick={() => setAlertOpen(true)}
        >
          Send system alert
        </Button>
      </Box>

      <SystemAlertDialog
        open={alertOpen}
        onClose={() => setAlertOpen(false)}
        cartId={cartId}
      />

      <Paper sx={{ mb: 2 }}>
        <Tabs
          value={tabValue}
          onChange={handleTabChange}
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab label="Dashboard" />
          <Tab label="System Status" />
          <Tab label="Patient Info" />
          <Tab label="File Transfers" />
          <Tab label="Tasks" />
          <Tab label="Settings" />
        </Tabs>
      </Paper>

      <Box sx={{ mt: 2 }}>
        {tabValue === 0 && <CartDashboard data={unifiedData} />}
        {tabValue === 1 && (
          <SystemStatus
            data={unifiedData}
            selectedCart={cartId}
            setSelectedCart={() => {}}
          />
        )}
        {tabValue === 2 && <PatientInfo data={patientInfoData} />}
        {tabValue === 3 && <FileTransferHistory data={transfersData} />}
        {tabValue === 4 && <Tasks data={tasksData} />}
        {tabValue === 5 && (
          <Settings selectedCart={cartId} setSelectedCart={() => {}} />
        )}
      </Box>
    </Box>
  );
}

export default CartDetail;
