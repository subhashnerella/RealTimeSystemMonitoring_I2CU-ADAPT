import React, { useState, useEffect, useRef } from "react";
import {
  Paper,
  Typography,
  Box,
  Grid,
  Card,
  CardContent,
  CircularProgress,
  Alert,
  Chip,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Button,
  ButtonGroup,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Snackbar,
  Checkbox,
  FormControlLabel,
  TextField,
  IconButton,
  Slider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from "@mui/material";
import {
  CheckCircle as CheckIcon,
  Error as ErrorIcon,
  Videocam as CameraIcon,
  Sensors as SensorIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  Warning as WarningIcon,
  PlayArrow as PlayIcon,
  Stop as StopIcon,
  Pause as PauseIcon,
  PlayCircle as ResumeIcon,
  Link as ConnectIcon,
  LinkOff as DisconnectIcon,
  Visibility as WatchIcon,
  VisibilityOff as StopWatchIcon,
  Delete as DeleteIcon,
  Block as BlockIcon,
  Thermostat as TemperatureIcon,
  WaterDrop as HumidityIcon,
  Speed as PressureIcon,
  LightMode as LightIcon,
  ArrowUpward as ArrowUpIcon,
  ArrowDownward as ArrowDownIcon,
  ArrowBack as ArrowLeftIcon,
  ArrowForward as ArrowRightIcon,
  ZoomIn as ZoomInIcon,
  ZoomOut as ZoomOutIcon,
  CenterFocusStrong as FocusIcon,
  Bookmark as BookmarkIcon,
  Place as PlaceIcon,
} from "@mui/icons-material";
import { DataGrid } from "@mui/x-data-grid";
import dayjs from "dayjs";
import { monitoringAPI, commandsAPI } from "../services/api";
import CartSelector from "./CartSelector";
import { StatCard } from "./common/StatCard";

// How often a running preview is renewed (the cart stops it after 2 minutes without renewal)
const PREVIEW_RENEW_MS = 60 * 1000;

function SystemStatus({ data: propData, selectedCart, setSelectedCart }) {
  const [data, setData] = useState(propData || null);
  const [loading, setLoading] = useState(!propData);
  const [error, setError] = useState(null);
  const [commandLoading, setCommandLoading] = useState(false);
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  });
  const [selectedCamera, setSelectedCamera] = useState("amcrest");
  const [depthPreviewActive, setDepthPreviewActive] = useState(false);
  const [rgbPreviewActive, setRgbPreviewActive] = useState(false);
  const [depthPreviewCamera, setDepthPreviewCamera] = useState(null);
  const [rgbPreviewCamera, setRgbPreviewCamera] = useState(null);
  const [folderCleanupData, setFolderCleanupData] = useState(null);
  /** Control Panel confirmation: run is invoked after dialog closes */
  const [controlConfirm, setControlConfirm] = useState(null);

  useEffect(() => {
    // If data is provided as prop, use it and don't fetch
    if (propData) {
      setData(propData);
      setLoading(false);
      // If folder_cleanup is already in propData (from CartDetail), use it
      // Otherwise fetch it separately if cart is available
      if (
        propData.folder_cleanup &&
        Object.keys(propData.folder_cleanup).length > 0
      ) {
        setFolderCleanupData(propData.folder_cleanup);
      } else if (selectedCart) {
        // Fetch folder cleanup separately
        const fetchFolderCleanup = async () => {
          try {
            const cleanupData =
              await monitoringAPI.getCartFolderCleanup(selectedCart);
            setFolderCleanupData(cleanupData);
          } catch (err) {
            // Silently fail - folder cleanup is optional
            if (err.response?.status !== 404) {
              console.error("Error fetching folder cleanup:", err);
            }
            setFolderCleanupData(null);
          }
        };
        fetchFolderCleanup();
      }
      return;
    }

    // Don't fetch if no cart is selected
    if (!selectedCart) {
      setLoading(false);
      return;
    }

    const fetchData = async () => {
      try {
        setLoading(true);
        const status = await monitoringAPI.getCartSystemStatus(selectedCart);
        setData(status);
        setError(null);
      } catch (err) {
        // Check if it's a 404 (not found) error
        if (err.response?.status === 404) {
          setError(null);
          setData(null);
        } else {
          setError(err.message);
        }
      } finally {
        setLoading(false);
      }
    };

    const fetchFolderCleanup = async () => {
      try {
        const cleanupData =
          await monitoringAPI.getCartFolderCleanup(selectedCart);
        setFolderCleanupData(cleanupData);
      } catch (err) {
        // Silently fail - folder cleanup is optional
        if (err.response?.status !== 404) {
          console.error("Error fetching folder cleanup:", err);
        }
        setFolderCleanupData(null);
      }
    };

    fetchData();
    fetchFolderCleanup();
  }, [propData, selectedCart]);

  // Previews running now, read when leaving the page (the cleanup below sees old state otherwise)
  const activePreviewsRef = useRef({ cart: null, cameras: [] });
  useEffect(() => {
    activePreviewsRef.current = {
      cart: selectedCart,
      cameras: [
        depthPreviewActive && depthPreviewCamera,
        rgbPreviewActive && rgbPreviewCamera,
      ].filter(Boolean),
    };
  }, [
    selectedCart,
    depthPreviewActive,
    depthPreviewCamera,
    rgbPreviewActive,
    rgbPreviewCamera,
  ]);

  // Keep running previews alive: the cart stops a preview that is not renewed within
  // 2 minutes (rabbitmq.preview_lease_seconds), so a closed dashboard does not leave it streaming
  useEffect(() => {
    const cameras = [
      depthPreviewActive && depthPreviewCamera,
      rgbPreviewActive && rgbPreviewCamera,
    ].filter(Boolean);
    if (!selectedCart || cameras.length === 0) return undefined;
    const timer = setInterval(() => {
      cameras.forEach((cameraId) => {
        commandsAPI
          .sendCommand(selectedCart, {
            action: "watch_preview",
            camera_id: cameraId,
          })
          .catch((err) =>
            console.warn(`Preview renewal for ${cameraId} failed:`, err),
          );
      });
    }, PREVIEW_RENEW_MS);
    return () => clearInterval(timer);
  }, [
    selectedCart,
    depthPreviewActive,
    depthPreviewCamera,
    rgbPreviewActive,
    rgbPreviewCamera,
  ]);

  // Stop previews when the cart changes or the page is left
  useEffect(() => {
    return () => {
      const { cart, cameras } = activePreviewsRef.current;
      if (cart) {
        cameras.forEach((cameraId) => {
          commandsAPI
            .sendCommand(cart, {
              action: "stop_watch_preview",
              camera_id: cameraId,
            })
            .catch(() => {}); // the cart's lease stops it anyway
        });
      }
      setDepthPreviewActive(false);
      setRgbPreviewActive(false);
      setDepthPreviewCamera(null);
      setRgbPreviewCamera(null);
    };
  }, [selectedCart]);

  const handleSendCommand = async (action, cameraId = null) => {
    if (!selectedCart) {
      setSnackbar({
        open: true,
        message: "Please select a cart first",
        severity: "warning",
      });
      return;
    }

    try {
      setCommandLoading(true);
      const command = {
        action,
      };

      // Add camera_id if action is not a bulk action
      if (
        !["start_all", "stop_all", "connect_all", "disconnect_all"].includes(
          action,
        )
      ) {
        // Use explicit cameraId if provided, otherwise use selectedCamera state
        command.camera_id = cameraId || selectedCamera;
      }

      // Add auto_process for stop_recording
      if (action === "stop_recording") {
        command.auto_process = true;
      }

      const result = await commandsAPI.sendCommand(selectedCart, command);

      setSnackbar({
        open: true,
        message: `Command "${action}" sent successfully`,
        severity: "success",
      });

      return result;
    } catch (err) {
      setSnackbar({
        open: true,
        // The cart's own error message when it reported one
        message: `Failed to send command: ${err.response?.data?.detail || err.message}`,
        severity: "error",
      });
      throw err; // Re-throw so calling code can handle it
    } finally {
      setCommandLoading(false);
    }
  };

  // Helper function to send command without managing loading state
  const sendCommandDirect = async (action, cameraId = null) => {
    if (!selectedCart) {
      throw new Error("Please select a cart first");
    }

    const command = {
      action,
    };

    // Add camera_id if action is not a bulk action
    if (
      !["start_all", "stop_all", "connect_all", "disconnect_all"].includes(
        action,
      )
    ) {
      command.camera_id = cameraId || selectedCamera;
    }

    return await commandsAPI.sendCommand(selectedCart, command);
  };

  // Handler for starting all previews
  const handleStartAllPreviews = async () => {
    if (!selectedCart) {
      setSnackbar({
        open: true,
        message: "Please select a cart first",
        severity: "warning",
      });
      return;
    }

    try {
      setCommandLoading(true);
      const promises = [];
      const errors = [];

      // Start depth preview if camera exists
      if (cameras.depth_camera?.camera_id) {
        const depthCameraId = cameras.depth_camera?.camera_id.toLowerCase();
        promises.push(
          sendCommandDirect("watch_preview", depthCameraId)
            .then(() => {
              setDepthPreviewActive(true);
              setDepthPreviewCamera(depthCameraId);
            })
            .catch((err) => {
              errors.push(`Depth camera: ${err.message}`);
            }),
        );
      }

      // Start RGB preview if camera exists
      if (cameras.rgb_camera?.camera_id) {
        const rgbCameraId = cameras.rgb_camera?.camera_id.toLowerCase();
        promises.push(
          sendCommandDirect("watch_preview", rgbCameraId)
            .then(() => {
              setRgbPreviewActive(true);
              setRgbPreviewCamera(rgbCameraId);
            })
            .catch((err) => {
              errors.push(`RGB camera: ${err.message}`);
            }),
        );
      }

      await Promise.all(promises);

      if (errors.length > 0) {
        setSnackbar({
          open: true,
          message: `Some previews failed to start: ${errors.join(", ")}`,
          severity: "warning",
        });
      } else {
        setSnackbar({
          open: true,
          message: "All previews started successfully",
          severity: "success",
        });
      }
    } catch (err) {
      setSnackbar({
        open: true,
        message: `Failed to start all previews: ${err.message}`,
        severity: "error",
      });
    } finally {
      setCommandLoading(false);
    }
  };

  // Handler for stopping all previews
  const handleStopAllPreviews = async () => {
    if (!selectedCart) {
      setSnackbar({
        open: true,
        message: "Please select a cart first",
        severity: "warning",
      });
      return;
    }

    try {
      setCommandLoading(true);
      const promises = [];
      const errors = [];

      // Stop depth preview if active
      if (depthPreviewActive && depthPreviewCamera) {
        promises.push(
          sendCommandDirect("stop_watch_preview", depthPreviewCamera)
            .then(() => {
              setDepthPreviewActive(false);
              setDepthPreviewCamera(null);
            })
            .catch((err) => {
              errors.push(`Depth camera: ${err.message}`);
            }),
        );
      }

      // Stop RGB preview if active
      if (rgbPreviewActive && rgbPreviewCamera) {
        promises.push(
          sendCommandDirect("stop_watch_preview", rgbPreviewCamera)
            .then(() => {
              setRgbPreviewActive(false);
              setRgbPreviewCamera(null);
            })
            .catch((err) => {
              errors.push(`RGB camera: ${err.message}`);
            }),
        );
      }

      await Promise.all(promises);

      if (errors.length > 0) {
        setSnackbar({
          open: true,
          message: `Some previews failed to stop: ${errors.join(", ")}`,
          severity: "warning",
        });
      } else {
        setSnackbar({
          open: true,
          message: "All previews stopped successfully",
          severity: "success",
        });
      }
    } catch (err) {
      setSnackbar({
        open: true,
        message: `Failed to stop all previews: ${err.message}`,
        severity: "error",
      });
    } finally {
      setCommandLoading(false);
    }
  };

  // PTZ control for RGB camera (POST /devices/.../ptz, RabbitMQ)
  // Sends all backend PtzCommand fields: ptz_command, camera_id, direction, speed, duration, preset_number
  const [ptzSpeed, setPtzSpeed] = useState(4.0);
  const [ptzDuration, setPtzDuration] = useState(0.3);
  const [ptzPresetNumber, setPtzPresetNumber] = useState(1);
  const [ptzMenuOpen, setPtzMenuOpen] = useState(false);
  const [expandedAdvancedOptions, setExpandedAdvancedOptions] = useState(false);
  const handlePtzCommand = async ({
    ptz_command,
    direction = "up",
    speed = ptzSpeed,
    duration = ptzDuration,
    preset_number = null,
  }) => {
    if (!selectedCart) {
      setSnackbar({
        open: true,
        message: "Please select a cart first",
        severity: "warning",
      });
      return;
    }
    const camera_id = cameras.rgb_camera?.camera_id?.toLowerCase() || null;
    if (!camera_id) {
      setSnackbar({
        open: true,
        message: "No RGB camera for PTZ",
        severity: "warning",
      });
      return;
    }
    try {
      setCommandLoading(true);
      await commandsAPI.sendPtz(selectedCart, {
        ptz_command,
        camera_id,
        direction,
        speed,
        duration,
        preset_number,
      });
      setSnackbar({
        open: true,
        message: `PTZ: ${ptz_command}${direction ? ` ${direction}` : ""}${preset_number != null ? ` preset ${preset_number}` : ""}`,
        severity: "success",
      });
    } catch (err) {
      setSnackbar({
        open: true,
        message: `PTZ failed: ${err.message}`,
        severity: "error",
      });
    } finally {
      setCommandLoading(false);
    }
  };

  const handleCloseSnackbar = () => {
    setSnackbar({ ...snackbar, open: false });
  };

  const openControlPanelConfirm = ({
    title,
    message,
    confirmLabel = "Confirm",
    confirmColor = "primary",
    run,
  }) => {
    setControlConfirm({ title, message, confirmLabel, confirmColor, run });
  };

  const handleConfirmControlPanel = async () => {
    const pending = controlConfirm;
    setControlConfirm(null);
    if (pending?.run) {
      await pending.run();
    }
  };

  if (loading && !data) {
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
    return <Alert severity="error">Error loading status: {error}</Alert>;
  }

  // If no data and no loading, show info message
  if (!data && !loading && selectedCart) {
    return (
      <>
        <Typography variant="h4" gutterBottom>
          System Status
        </Typography>
        {!propData && (
          <CartSelector
            selectedCart={selectedCart}
            onSelectCart={setSelectedCart}
          />
        )}
        <Alert severity="info">
          No system status available for this cart yet.
        </Alert>
      </>
    );
  }

  const recording = data?.recording || {};
  const cameras = recording?.cameras || {};
  const thunderboard = recording?.thunderboard || {};

  // Transform folder cleanup data from API format to component format
  const folderCleanup = folderCleanupData;

  // Helper functions to check connection and recording status
  const areAllDevicesConnected = () => {
    const depthConnected = cameras.depth_camera?.is_connected ?? false;
    const rgbConnected = cameras.rgb_camera?.is_connected ?? false;
    const thunderboardConnected = thunderboard?.is_connected ?? false;

    // Check if all existing devices are connected
    const devices = [];
    if (cameras.depth_camera) devices.push(depthConnected);
    if (cameras.rgb_camera) devices.push(rgbConnected);
    if (thunderboard) devices.push(thunderboardConnected);

    // If no devices exist, return false (can't connect nothing)
    if (devices.length === 0) return false;

    // All devices must be connected
    return devices.every((connected) => connected === true);
  };

  const areAllDevicesDisconnected = () => {
    const depthConnected = cameras.depth_camera?.is_connected ?? false;
    const rgbConnected = cameras.rgb_camera?.is_connected ?? false;
    const thunderboardConnected = thunderboard?.is_connected ?? false;

    // Check if all existing devices are disconnected
    const devices = [];
    if (cameras.depth_camera) devices.push(depthConnected);
    if (cameras.rgb_camera) devices.push(rgbConnected);
    if (thunderboard) devices.push(thunderboardConnected);

    // If no devices exist, return false (can't disconnect nothing)
    if (devices.length === 0) return false;

    // All devices must be disconnected
    return devices.every((connected) => connected === false);
  };

  const isEverythingRecording = () => {
    const depthRecording = cameras.depth_camera?.is_recording ?? false;
    const rgbRecording = cameras.rgb_camera?.is_recording ?? false;
    const thunderboardStreaming = thunderboard?.is_streaming ?? false;

    // Check if all existing devices are recording/streaming
    const devices = [];
    if (cameras.depth_camera) devices.push(depthRecording);
    if (cameras.rgb_camera) devices.push(rgbRecording);
    if (thunderboard) devices.push(thunderboardStreaming);

    // If no devices exist, return false (nothing to record)
    if (devices.length === 0) return false;

    // All devices must be recording/streaming
    return devices.every((recording) => recording === true);
  };

  const isNothingRecording = () => {
    const depthRecording = cameras.depth_camera?.is_recording ?? false;
    const rgbRecording = cameras.rgb_camera?.is_recording ?? false;
    const thunderboardStreaming = thunderboard?.is_streaming ?? false;

    // Check if all existing devices are not recording/streaming
    const devices = [];
    if (cameras.depth_camera) devices.push(depthRecording);
    if (cameras.rgb_camera) devices.push(rgbRecording);
    if (thunderboard) devices.push(thunderboardStreaming);

    // If no devices exist, return false (nothing to stop)
    if (devices.length === 0) return false;

    // All devices must not be recording/streaming
    return devices.every((recording) => recording === false);
  };

  const areAnyDevicesDisconnected = () => {
    const depthConnected = cameras.depth_camera?.is_connected ?? false;
    const rgbConnected = cameras.rgb_camera?.is_connected ?? false;
    const thunderboardConnected = thunderboard?.is_connected ?? false;

    // Check if any existing devices are disconnected
    const devices = [];
    if (cameras.depth_camera) devices.push(depthConnected);
    if (cameras.rgb_camera) devices.push(rgbConnected);
    if (thunderboard) devices.push(thunderboardConnected);

    // If no devices exist, return true (can't start if nothing exists)
    if (devices.length === 0) return true;

    // Return true if any device is disconnected
    return devices.some((connected) => connected === false);
  };

  const areAnyCamerasDisconnected = () => {
    const depthConnected = cameras.depth_camera?.is_connected ?? false;
    const rgbConnected = cameras.rgb_camera?.is_connected ?? false;

    // Check if any existing cameras are disconnected
    const cameraDevices = [];
    if (cameras.depth_camera) cameraDevices.push(depthConnected);
    if (cameras.rgb_camera) cameraDevices.push(rgbConnected);

    // If no cameras exist, return true (can't preview if no cameras)
    if (cameraDevices.length === 0) return true;

    // Return true if any camera is disconnected
    return cameraDevices.some((connected) => connected === false);
  };

  const areAllPreviewsActive = () => {
    // Check if all existing camera previews are active
    const previews = [];
    if (cameras.depth_camera) previews.push(depthPreviewActive);
    if (cameras.rgb_camera) previews.push(rgbPreviewActive);

    // If no cameras exist, return false (can't have all previews on if no cameras)
    if (previews.length === 0) return false;

    // All existing camera previews must be active
    return previews.every((active) => active === true);
  };

  const StatusCard = ({ title, children }) => (
    <Card sx={{ mb: 2 }}>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          {title}
        </Typography>
        {children}
      </CardContent>
    </Card>
  );

  // Build cleanup history array
  const cleanupHistory = folderCleanup?.history || [];

  // Define columns for cleanup history data grid
  const columns = [
    {
      field: "timestamp",
      headerName: "Timestamp",
      flex: 1,
      valueFormatter: (params) =>
        params ? dayjs(params).format("YYYY-MM-DD HH:mm:ss") : "N/A",
    },
    {
      field: "date_folder",
      headerName: "Date Folder",
      flex: 1,
    },
    {
      field: "status",
      headerName: "Status",
      flex: 1,
      renderCell: (params) => (
        <Chip
          icon={
            params.row.notIdentical ? (
              <WarningIcon />
            ) : params.row.removed ? (
              <CheckIcon />
            ) : (
              <ErrorIcon />
            )
          }
          label={
            params.row.notIdentical
              ? "Not Identical"
              : params.row.removed
                ? "Removed"
                : "Failed"
          }
          color={
            params.row.notIdentical
              ? "warning"
              : params.row.removed
                ? "success"
                : "error"
          }
          size="small"
        />
      ),
    },
    {
      field: "details",
      headerName: "Details",
      flex: 2,
      sortable: false,
      renderCell: (params) => (
        <Accordion
          sx={{
            boxShadow: "none",
            "&:before": { display: "none" },
            width: "100%",
          }}
        >
          <AccordionSummary
            expandIcon={<ExpandMoreIcon />}
            sx={{
              minHeight: "auto",
              "& .MuiAccordionSummary-content": {
                margin: "8px 0",
              },
            }}
          >
            <Typography variant="body2">View Details</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                gap: 1,
              }}
            >
              {params.row.message && (
                <Box>
                  <Typography variant="caption" color="textSecondary">
                    Message:
                  </Typography>
                  <Typography variant="body2">{params.row.message}</Typography>
                </Box>
              )}
              {params.row.date_folder && (
                <Box>
                  <Typography variant="caption" color="textSecondary">
                    Date Folder:
                  </Typography>
                  <Typography variant="body2" sx={{ wordBreak: "break-all" }}>
                    {params.row.date_folder}
                  </Typography>
                </Box>
              )}
              {params.row.removed_folders &&
                params.row.removed_folders.length > 0 && (
                  <Box>
                    <Typography variant="caption" color="textSecondary">
                      Removed Folders ({params.row.removed_folders.length}):
                    </Typography>
                    <Box
                      sx={{
                        display: "flex",
                        gap: 1,
                        flexWrap: "wrap",
                        mt: 0.5,
                      }}
                    >
                      {params.row.removed_folders.map((folder, idx) => (
                        <Chip key={idx} label={folder} size="small" />
                      ))}
                    </Box>
                  </Box>
                )}
              {params.row.error && (
                <Box>
                  <Typography variant="caption" color="error">
                    Error:
                  </Typography>
                  <Typography variant="body2" color="error">
                    {params.row.error}
                  </Typography>
                </Box>
              )}
            </Box>
          </AccordionDetails>
        </Accordion>
      ),
    },
  ];

  // Prepare rows
  const rows = cleanupHistory
    .sort((a, b) => {
      const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return timeB - timeA;
    })
    .map((cleanup, index) => ({
      ...cleanup,
      id: cleanup.id || `cleanup-${index}-${cleanup.timestamp}`,
      notIdentical: cleanup.message.includes("not identical"),
    }));

  // Collect all removed folders from all rows
  const allRemovedFolders = rows.reduce((acc, row) => {
    if (row.removed) {
      return [...acc, row.date_folder];
    }
    return acc;
  }, []);

  // Remove duplicates and sort
  const uniqueRemovedFolders = [...new Set(allRemovedFolders)].sort();

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        System Status
      </Typography>

      {!propData && (
        <CartSelector
          selectedCart={selectedCart}
          onSelectCart={setSelectedCart}
        />
      )}

      {!selectedCart && !propData ? (
        <Alert severity="info">
          Please select a cart to view system status
        </Alert>
      ) : (
        <>
          <Typography variant="body2" color="textSecondary" sx={{ mb: 3 }}>
            Last updated:{" "}
            {data?.last_updated
              ? dayjs(data.last_updated).format("YYYY-MM-DD HH:mm:ss")
              : "N/A"}
          </Typography>

          {/* Top Row: Recording Status and Thunderboard Status */}
          <Grid container spacing={2} sx={{ mb: 3 }}>
            {/* Recording Status */}
            <Grid item xs={12} md={6}>
              <StatusCard title="Recording Status">
                <Grid container spacing={2}>
                  <Grid item>
                    <StatCard
                      title={`Depth Camera (${cameras.depth_camera?.camera_id})`}
                      value={
                        <Box>
                          <Box sx={{ display: "flex", gap: 1, mb: 1 }}>
                            <Chip
                              label={cameras.depth_camera?.connection_status}
                              color={
                                cameras.depth_camera?.is_connected
                                  ? "success"
                                  : "error"
                              }
                              size="small"
                            />
                            <Chip
                              label={cameras.depth_camera?.recording_status}
                              color={
                                cameras.depth_camera?.is_recording
                                  ? "success"
                                  : "error"
                              }
                              size="small"
                            />
                          </Box>
                          {cameras.depth_camera?.recording_start_time && (
                            <Typography variant="body2" color="textSecondary">
                              Started:{" "}
                              {dayjs(
                                cameras.depth_camera?.recording_start_time,
                              ).format("YYYY-MM-DD HH:mm:ss")}
                            </Typography>
                          )}
                          {cameras.depth_camera?.recording_duration_formatted && (
                            <Chip
                              label={
                                "Duration: " +
                                cameras.depth_camera?.recording_duration_formatted
                              }
                              color="primary"
                              size="small"
                            />
                          )}
                        </Box>
                      }
                      icon={<CameraIcon />}
                      color="primary"
                      size="small"
                    />
                  </Grid>

                  <Grid item>
                    <StatCard
                      title={`RGB Camera (${cameras.rgb_camera?.camera_id})`}
                      value={
                        <Box>
                          <Box sx={{ display: "flex", gap: 1, mb: 1 }}>
                            <Chip
                              label={cameras.rgb_camera?.connection_status}
                              color={
                                cameras.rgb_camera?.is_connected
                                  ? "success"
                                  : "error"
                              }
                              size="small"
                            />
                            <Chip
                              label={cameras.rgb_camera?.recording_status}
                              color={
                                cameras.rgb_camera?.is_recording
                                  ? "success"
                                  : "error"
                              }
                              size="small"
                            />
                          </Box>
                          {cameras.rgb_camera?.recording_start_time && (
                            <Typography variant="body2" color="textSecondary">
                              Started:{" "}
                              {dayjs(
                                cameras.rgb_camera?.recording_start_time,
                              ).format("YYYY-MM-DD HH:mm:ss")}
                            </Typography>
                          )}
                          {cameras.rgb_camera?.recording_duration_formatted && (
                            <Chip
                              label={
                                "Duration: " +
                                cameras.rgb_camera?.recording_duration_formatted
                              }
                              color="primary"
                              size="small"
                            />
                          )}
                        </Box>
                      }
                      icon={<CameraIcon />}
                      color="primary"
                      size="small"
                    />
                  </Grid>

                  <Grid item>
                    <StatCard
                      title={`Environmental Sensor (Thunderboard)`}
                      value={
                        <>
                          <Box>
                            <Box sx={{ display: "flex", gap: 1, mb: 1 }}>
                              <Chip
                                label={thunderboard.connection_status}
                                color={
                                  thunderboard.is_connected
                                    ? "success"
                                    : "error"
                                }
                                size="small"
                              />
                              <Chip
                                label={thunderboard.streaming_status}
                                color={
                                  thunderboard.is_streaming
                                    ? "success"
                                    : "error"
                                }
                                size="small"
                              />
                            </Box>
                          </Box>

                          {thunderboard?.latest_data?.timestamp && (
                            <Grid item xs={12}>
                              <Typography variant="body2" color="textSecondary">
                                Last reading:{" "}
                                {dayjs(
                                  thunderboard.latest_data.timestamp,
                                ).format("YYYY-MM-DD HH:mm:ss")}
                              </Typography>
                              <Chip
                                label={
                                  "File Name: " +
                                  thunderboard?.csv_file_path?.split("\\").pop()
                                }
                                color="primary"
                                size="small"
                              />
                            </Grid>
                          )}
                        </>
                      }
                      icon={<SensorIcon />}
                      color="primary"
                      size="small"
                    />
                  </Grid>

                  {thunderboard?.latest_data && (
                    <Grid container spacing={2} sx={{ mt: 2 }}>
                      <Grid item width="100%">
                        <Typography variant="body2" color="textSecondary">
                          Updated Time:{" "}
                          {dayjs(thunderboard.latest_data.timestamp).format("YYYY-MM-DD HH:mm:ss")}
                        </Typography>
                      </Grid>
                      <Grid item xs={6} sm={4} md={3}>
                        <StatCard
                          title="Temperature"
                          value={`${thunderboard.latest_data.temperature}°C`}
                          icon={<TemperatureIcon />}
                          color="error"
                          size="small"
                        />
                      </Grid>
                      <Grid item xs={6} sm={4} md={3}>
                        <StatCard
                          title="Humidity"
                          value={`${thunderboard.latest_data.humidity}%`}
                          icon={<HumidityIcon />}
                          color="primary"
                          size="small"
                        />
                      </Grid>
                      <Grid item xs={6} sm={4} md={3}>
                        <StatCard
                          title="Pressure"
                          value={`${thunderboard.latest_data.pressure} hPa`}
                          icon={<PressureIcon />}
                          color="secondary"
                          size="small"
                        />
                      </Grid>
                      <Grid item xs={6} sm={4} md={3}>
                        <StatCard
                          title="Light"
                          value={`${thunderboard.latest_data.light} lux`}
                          icon={<LightIcon />}
                          color="warning"
                          size="small"
                        />
                      </Grid>
                    </Grid>
                  )}
                </Grid>
              </StatusCard>
            </Grid>
          </Grid>

          {/* Control Panel - Device Commands Section */}
          <StatusCard title="Control Panel">
            <Grid container spacing={2}>
              {/* Global Controls */}
              <Grid item sx={{ width: "100%" }}>
                <Box
                  sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}
                >
                  <Typography variant="subtitle1" sx={{ fontWeight: "bold" }}>
                    Global Controls
                  </Typography>
                  {commandLoading && (
                    <CircularProgress size={16} sx={{ ml: 1 }} />
                  )}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                  <Button
                    variant="outlined"
                    startIcon={<ConnectIcon />}
                    onClick={() =>
                      openControlPanelConfirm({
                        title: "Connect all devices?",
                        message: `Send connect to every device on cart ${selectedCart || "this cart"}.`,
                        confirmLabel: "Connect all",
                        confirmColor: "success",
                        run: () => handleSendCommand("connect_all"),
                      })
                    }
                    disabled={commandLoading || areAllDevicesConnected()}
                    color="success"
                    size="small"
                  >
                    Connect All
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<DisconnectIcon />}
                    onClick={() =>
                      openControlPanelConfirm({
                        title: "Disconnect all devices?",
                        message: `Send disconnect to every device on cart ${selectedCart || "this cart"}.`,
                        confirmLabel: "Disconnect all",
                        confirmColor: "error",
                        run: () => handleSendCommand("disconnect_all"),
                      })
                    }
                    disabled={commandLoading || areAllDevicesDisconnected()}
                    color="error"
                    size="small"
                  >
                    Disconnect All
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<PlayIcon />}
                    onClick={() =>
                      openControlPanelConfirm({
                        title: "Start recording on all devices?",
                        message: `Start recording on every device on cart ${selectedCart || "this cart"}.`,
                        confirmLabel: "Start all",
                        confirmColor: "success",
                        run: () => handleSendCommand("start_all"),
                      })
                    }
                    disabled={
                      commandLoading ||
                      isEverythingRecording() ||
                      areAnyDevicesDisconnected()
                    }
                    color="success"
                    size="small"
                  >
                    Start Recording All
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<StopIcon />}
                    onClick={() =>
                      openControlPanelConfirm({
                        title: "Stop recording on all devices?",
                        message: `Stop recording on every device on cart ${selectedCart || "this cart"}.`,
                        confirmLabel: "Stop all",
                        confirmColor: "error",
                        run: () => handleSendCommand("stop_all"),
                      })
                    }
                    disabled={commandLoading || isNothingRecording()}
                    color="error"
                    size="small"
                  >
                    Stop Recording All
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<WatchIcon />}
                    onClick={() =>
                      openControlPanelConfirm({
                        title: "Start all camera previews?",
                        message: `Start preview streams for available cameras on cart ${selectedCart || "this cart"}.`,
                        confirmLabel: "Start previews",
                        confirmColor: "success",
                        run: () => handleStartAllPreviews(),
                      })
                    }
                    disabled={
                      commandLoading ||
                      areAnyCamerasDisconnected() ||
                      areAllPreviewsActive()
                    }
                    color="success"
                    size="small"
                  >
                    Start Preview All
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<StopWatchIcon />}
                    onClick={() =>
                      openControlPanelConfirm({
                        title: "Stop all camera previews?",
                        message: `Stop active preview streams on cart ${selectedCart || "this cart"}.`,
                        confirmLabel: "Stop previews",
                        confirmColor: "error",
                        run: () => handleStopAllPreviews(),
                      })
                    }
                    disabled={
                      commandLoading ||
                      (!depthPreviewActive && !rgbPreviewActive)
                    }
                    color="error"
                    size="small"
                  >
                    Stop Preview All
                  </Button>
                </Box>
              </Grid>

              {/* Advanced Options Accordion */}
              <Grid item>
                <Box sx={{ display: "inline-block" }}>
                  <Accordion
                    sx={{ width: "auto" }}
                    expanded={expandedAdvancedOptions}
                  >
                    <AccordionSummary
                      expandIcon={<ExpandMoreIcon />}
                      onClick={() =>
                        setExpandedAdvancedOptions(!expandedAdvancedOptions)
                      }
                    >
                      <Typography variant="body2" color="textSecondary">
                        Show Advanced Options
                      </Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Grid container spacing={2}>
                        {/* Connection Controls */}
                        <Grid item>
                          <Typography
                            variant="subtitle1"
                            gutterBottom
                            sx={{ fontWeight: "bold" }}
                          >
                            Connection Controls
                          </Typography>
                          <Box sx={{ mb: 2 }}>
                            <FormControl fullWidth size="small" sx={{ mb: 2 }}>
                              <InputLabel>Camera</InputLabel>
                              <Select
                                value={selectedCamera}
                                label="Camera"
                                onChange={(e) =>
                                  setSelectedCamera(e.target.value)
                                }
                              >
                                <MenuItem
                                  value={cameras.depth_camera?.camera_id}
                                >
                                  {`Depth Camera: ${cameras.depth_camera?.camera_id}`}
                                </MenuItem>
                                <MenuItem value={cameras.rgb_camera?.camera_id}>
                                  {`RGB Camera: ${cameras.rgb_camera?.camera_id}`}
                                </MenuItem>
                              </Select>
                            </FormControl>
                            <Box sx={{ display: "flex", gap: 1 }}>
                              <Button
                                startIcon={<ConnectIcon />}
                                onClick={() =>
                                  openControlPanelConfirm({
                                    title: "Connect device?",
                                    message: `Send connect for camera ${selectedCamera} on cart ${selectedCart || "this cart"}.`,
                                    confirmLabel: "Connect",
                                    confirmColor: "success",
                                    run: () => handleSendCommand("connect"),
                                  })
                                }
                                variant="outlined"
                                disabled={commandLoading}
                                color="success"
                                size="small"
                              >
                                Connect
                              </Button>
                              <Button
                                startIcon={<DisconnectIcon />}
                                onClick={() =>
                                  openControlPanelConfirm({
                                    title: "Disconnect device?",
                                    message: `Send disconnect for camera ${selectedCamera} on cart ${selectedCart || "this cart"}.`,
                                    confirmLabel: "Disconnect",
                                    confirmColor: "error",
                                    run: () => handleSendCommand("disconnect"),
                                  })
                                }
                                variant="outlined"
                                disabled={commandLoading}
                                color="error"
                                size="small"
                              >
                                Disconnect
                              </Button>
                            </Box>
                          </Box>
                        </Grid>

                        <Grid item>
                          <Typography
                            variant="subtitle1"
                            gutterBottom
                            sx={{ fontWeight: "bold" }}
                          >
                            Environmental Sensor (Thunderboard)
                          </Typography>
                          <Box sx={{ mb: 2 }}>
                            <Box sx={{ display: "flex", gap: 1 }}>
                              <Button
                                startIcon={<ConnectIcon />}
                                onClick={() =>
                                  openControlPanelConfirm({
                                    title: "Connect environmental sensor?",
                                    message: `Send connect for the environmental sensor (Thunderboard) on cart ${selectedCart || "this cart"}.`,
                                    confirmLabel: "Connect",
                                    confirmColor: "success",
                                    run: () =>
                                      handleSendCommand("connect_env_sensor"),
                                  })
                                }
                                variant="outlined"
                                disabled={commandLoading}
                                color="success"
                                size="small"
                              >
                                Connect
                              </Button>
                              <Button
                                startIcon={<DisconnectIcon />}
                                onClick={() =>
                                  openControlPanelConfirm({
                                    title: "Disconnect environmental sensor?",
                                    message: `Send disconnect for the environmental sensor (Thunderboard) on cart ${selectedCart || "this cart"}.`,
                                    confirmLabel: "Disconnect",
                                    confirmColor: "error",
                                    run: () =>
                                      handleSendCommand(
                                        "disconnect_env_sensor",
                                      ),
                                  })
                                }
                                variant="outlined"
                                disabled={commandLoading}
                                color="error"
                                size="small"
                              >
                                Disconnect
                              </Button>
                            </Box>
                          </Box>
                        </Grid>

                        {/* Recording Controls */}
                        <Grid item>
                          <Typography
                            variant="subtitle1"
                            gutterBottom
                            sx={{ fontWeight: "bold" }}
                          >
                            Recording Controls
                          </Typography>
                          <Box sx={{ mb: 2 }}>
                            <FormControl fullWidth size="small" sx={{ mb: 2 }}>
                              <InputLabel>Camera</InputLabel>
                              <Select
                                value={selectedCamera}
                                label="Camera"
                                onChange={(e) =>
                                  setSelectedCamera(e.target.value)
                                }
                              >
                                <MenuItem
                                  value={cameras.depth_camera?.camera_id}
                                >
                                  {`Depth Camera: ${cameras.depth_camera?.camera_id}`}
                                </MenuItem>
                                <MenuItem value={cameras.rgb_camera?.camera_id}>
                                  {`RGB Camera: ${cameras.rgb_camera?.camera_id}`}
                                </MenuItem>
                              </Select>
                            </FormControl>

                            <Box sx={{ display: "flex", gap: 1 }}>
                              <Button
                                startIcon={<PlayIcon />}
                                onClick={() =>
                                  openControlPanelConfirm({
                                    title: "Start recording?",
                                    message: `Start recording for camera ${selectedCamera} on cart ${selectedCart || "this cart"}.`,
                                    confirmLabel: "Start recording",
                                    confirmColor: "success",
                                    run: () =>
                                      handleSendCommand("start_recording"),
                                  })
                                }
                                color="success"
                                variant="outlined"
                                disabled={commandLoading}
                                size="small"
                              >
                                Start Recording
                              </Button>
                              <Button
                                startIcon={<StopIcon />}
                                onClick={() =>
                                  openControlPanelConfirm({
                                    title: "Stop recording?",
                                    message: `Stop recording for camera ${selectedCamera} on cart ${selectedCart || "this cart"}. Auto-process will run when stopping.`,
                                    confirmLabel: "Stop recording",
                                    confirmColor: "error",
                                    run: () =>
                                      handleSendCommand("stop_recording"),
                                  })
                                }
                                color="error"
                                variant="outlined"
                                disabled={commandLoading}
                                size="small"
                              >
                                Stop Recording
                              </Button>
                              <Button
                                variant="outlined"
                                disabled={commandLoading}
                                startIcon={<PauseIcon />}
                                onClick={() =>
                                  openControlPanelConfirm({
                                    title: "Pause recording?",
                                    message: `Pause recording for camera ${selectedCamera} on cart ${selectedCart || "this cart"}.`,
                                    confirmLabel: "Pause",
                                    confirmColor: "primary",
                                    run: () =>
                                      handleSendCommand("pause_recording"),
                                  })
                                }
                                size="small"
                              >
                                Pause
                              </Button>
                              <Button
                                variant="outlined"
                                disabled={commandLoading}
                                startIcon={<ResumeIcon />}
                                onClick={() =>
                                  openControlPanelConfirm({
                                    title: "Resume recording?",
                                    message: `Resume recording for camera ${selectedCamera} on cart ${selectedCart || "this cart"}.`,
                                    confirmLabel: "Resume",
                                    confirmColor: "primary",
                                    run: () =>
                                      handleSendCommand("resume_recording"),
                                  })
                                }
                                size="small"
                              >
                                Resume
                              </Button>
                            </Box>
                          </Box>
                        </Grid>
                      </Grid>
                    </AccordionDetails>
                  </Accordion>
                </Box>
              </Grid>
            </Grid>
          </StatusCard>

          {/* Preview Row: Depth (left) | RGB (Right); PTZ floats on top of Depth when open */}
          <Grid container sx={{ mb: 3 }}>
            {/* Left column: Depth Preview with PTZ overlay when open */}
            <Grid item width="50%" sx={{ position: "relative" }}>
              {ptzMenuOpen && cameras.rgb_camera?.camera_id && (
                <Card
                  sx={{
                    position: "absolute",
                    top: 0,
                    left: 300,
                    right: 0,
                    zIndex: 10,
                    maxHeight: "90%",
                    overflow: "auto",
                    boxShadow: 3,
                    backgroundColor: "background.paper",
                  }}
                >
                  <CardContent sx={{ "& .MuiSlider-root": { maxWidth: 200 } }}>
                    <Typography
                      variant="subtitle1"
                      fontWeight="bold"
                      sx={{ mb: 1.5 }}
                    >
                      PTZ Controls
                    </Typography>

                    {/* Movement (joystick) */}
                    <Typography
                      variant="caption"
                      color="textSecondary"
                      fontWeight="medium"
                      display="block"
                      sx={{ mb: 0.5 }}
                    >
                      Movement
                    </Typography>
                    <Box
                      sx={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr 1fr",
                        gap: 0.5,
                        width: "min-content",
                        mb: 2,
                      }}
                    >
                      <Button
                        variant="outlined"
                        size="small"
                        sx={{ minWidth: 36, minHeight: 36 }}
                        onClick={() =>
                          handlePtzCommand({
                            ptz_command: "move",
                            direction: "upleft",
                          })
                        }
                        disabled={commandLoading || areAnyCamerasDisconnected()}
                        title="Move Up-Left"
                      >
                        <ArrowUpIcon
                          sx={{ transform: "rotate(-45deg)", fontSize: 18 }}
                        />
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        sx={{ minWidth: 36, minHeight: 36 }}
                        onClick={() =>
                          handlePtzCommand({
                            ptz_command: "move",
                            direction: "up",
                          })
                        }
                        disabled={commandLoading || areAnyCamerasDisconnected()}
                        title="Move Up"
                      >
                        <ArrowUpIcon />
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        sx={{ minWidth: 36, minHeight: 36 }}
                        onClick={() =>
                          handlePtzCommand({
                            ptz_command: "move",
                            direction: "upright",
                          })
                        }
                        disabled={commandLoading || areAnyCamerasDisconnected()}
                        title="Move Up-Right"
                      >
                        <ArrowUpIcon
                          sx={{ transform: "rotate(45deg)", fontSize: 18 }}
                        />
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        sx={{ minWidth: 36, minHeight: 36 }}
                        onClick={() =>
                          handlePtzCommand({
                            ptz_command: "move",
                            direction: "left",
                          })
                        }
                        disabled={commandLoading || areAnyCamerasDisconnected()}
                        title="Move Left"
                      >
                        <ArrowLeftIcon />
                      </Button>
                      <Box
                        sx={{
                          minWidth: 36,
                          minHeight: 36,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Button
                          variant="outlined"
                          size="small"
                          color="secondary"
                          sx={{ minWidth: 28, minHeight: 28 }}
                          onClick={() =>
                            handlePtzCommand({ ptz_command: "stop" })
                          }
                          disabled={
                            commandLoading || areAnyCamerasDisconnected()
                          }
                          title="Stop"
                        >
                          <StopIcon sx={{ fontSize: 16 }} />
                        </Button>
                      </Box>
                      <Button
                        variant="outlined"
                        size="small"
                        sx={{ minWidth: 36, minHeight: 36 }}
                        onClick={() =>
                          handlePtzCommand({
                            ptz_command: "move",
                            direction: "right",
                          })
                        }
                        disabled={commandLoading || areAnyCamerasDisconnected()}
                        title="Move Right"
                      >
                        <ArrowRightIcon />
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        sx={{ minWidth: 36, minHeight: 36 }}
                        onClick={() =>
                          handlePtzCommand({
                            ptz_command: "move",
                            direction: "downleft",
                          })
                        }
                        disabled={commandLoading || areAnyCamerasDisconnected()}
                        title="Move Down-Left"
                      >
                        <ArrowDownIcon
                          sx={{ transform: "rotate(45deg)", fontSize: 18 }}
                        />
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        sx={{ minWidth: 36, minHeight: 36 }}
                        onClick={() =>
                          handlePtzCommand({
                            ptz_command: "move",
                            direction: "down",
                          })
                        }
                        disabled={commandLoading || areAnyCamerasDisconnected()}
                        title="Move Down"
                      >
                        <ArrowDownIcon />
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        sx={{ minWidth: 36, minHeight: 36 }}
                        onClick={() =>
                          handlePtzCommand({
                            ptz_command: "move",
                            direction: "downright",
                          })
                        }
                        disabled={commandLoading || areAnyCamerasDisconnected()}
                        title="Move Down-Right"
                      >
                        <ArrowDownIcon
                          sx={{ transform: "rotate(-45deg)", fontSize: 18 }}
                        />
                      </Button>
                    </Box>

                    {/* Zoom */}
                    <Typography
                      variant="caption"
                      color="textSecondary"
                      fontWeight="medium"
                      display="block"
                      sx={{ mb: 0.5 }}
                    >
                      Zoom
                    </Typography>
                    <Box sx={{ display: "flex", gap: 1, mb: 2 }}>
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<ZoomInIcon />}
                        onClick={() =>
                          handlePtzCommand({
                            ptz_command: "zoom",
                            direction: "in",
                          })
                        }
                        disabled={commandLoading || areAnyCamerasDisconnected()}
                        title="Zoom In"
                      >
                        In
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<ZoomOutIcon />}
                        onClick={() =>
                          handlePtzCommand({
                            ptz_command: "zoom",
                            direction: "out",
                          })
                        }
                        disabled={commandLoading || areAnyCamerasDisconnected()}
                        title="Zoom Out"
                      >
                        Out
                      </Button>
                    </Box>

                    {/* Movement Settings */}
                    <Typography
                      variant="caption"
                      color="textSecondary"
                      fontWeight="medium"
                      display="block"
                      sx={{ mb: 0.5 }}
                    >
                      Movement Settings
                    </Typography>
                    <Box sx={{ mb: 2 }}>
                      <Typography
                        variant="caption"
                        display="block"
                        sx={{ mb: 0.25 }}
                      >
                        Movement Speed{" "}
                        <Typography
                          component="span"
                          variant="caption"
                          fontWeight="bold"
                          color="primary"
                        >
                          {ptzSpeed}
                        </Typography>
                      </Typography>
                      <Box
                        sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
                      >
                        <Typography variant="caption" color="textSecondary">
                          Slower
                        </Typography>
                        <Slider
                          size="small"
                          value={ptzSpeed}
                          onChange={(_, v) => setPtzSpeed(v)}
                          min={1}
                          max={8}
                          step={1}
                          valueLabelDisplay="auto"
                          sx={{ maxWidth: 140 }}
                        />
                        <Typography variant="caption" color="textSecondary">
                          Faster
                        </Typography>
                      </Box>
                      <Typography
                        variant="caption"
                        display="block"
                        sx={{ mt: 1, mb: 0.25 }}
                      >
                        Movement Distance{" "}
                        <Typography
                          component="span"
                          variant="caption"
                          fontWeight="bold"
                          color="primary"
                        >
                          {ptzDuration.toFixed(1)}s
                        </Typography>
                      </Typography>
                      <Box
                        sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
                      >
                        <Typography variant="caption" color="textSecondary">
                          Shorter
                        </Typography>
                        <Slider
                          size="small"
                          value={ptzDuration}
                          onChange={(_, v) => setPtzDuration(v)}
                          min={0.1}
                          max={2}
                          step={0.1}
                          valueLabelDisplay="auto"
                          valueLabelFormat={(v) => `${v}s`}
                          sx={{ maxWidth: 140 }}
                        />
                        <Typography variant="caption" color="textSecondary">
                          Longer
                        </Typography>
                      </Box>
                    </Box>

                    {/* Saved Positions */}
                    <Typography
                      variant="caption"
                      color="textSecondary"
                      fontWeight="medium"
                      display="block"
                      sx={{ mb: 0.5 }}
                    >
                      Saved Positions
                    </Typography>
                    <Box
                      sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: 1,
                        mb: 1.5,
                      }}
                    >
                      <Box
                        sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
                      >
                        <Typography variant="caption">Position #</Typography>
                        <TextField
                          size="small"
                          type="number"
                          value={ptzPresetNumber}
                          onChange={(e) =>
                            setPtzPresetNumber(
                              Math.min(
                                255,
                                Math.max(1, Number(e.target.value) || 1),
                              ),
                            )
                          }
                          inputProps={{ min: 1, max: 255 }}
                          sx={{ width: 64 }}
                        />
                      </Box>
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<BookmarkIcon />}
                        onClick={() =>
                          handlePtzCommand({
                            ptz_command: "set_preset",
                            preset_number: ptzPresetNumber,
                          })
                        }
                        disabled={commandLoading || areAnyCamerasDisconnected()}
                        title="Save current position"
                      >
                        Save
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<PlaceIcon />}
                        onClick={() =>
                          handlePtzCommand({
                            ptz_command: "goto_preset",
                            preset_number: ptzPresetNumber,
                          })
                        }
                        disabled={commandLoading || areAnyCamerasDisconnected()}
                        title="Go to saved position"
                      >
                        Go To
                      </Button>
                    </Box>

                    {/* Tip */}
                    <Typography
                      variant="caption"
                      color="textSecondary"
                      display="block"
                      sx={{ fontStyle: "italic" }}
                    >
                      Tip: Use slower speed + shorter distance for precise
                      adjustments
                    </Typography>
                  </CardContent>
                </Card>
              )}
              <StatusCard title="Depth Preview">
                <Box
                  sx={{
                    width: "100%",
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    backgroundColor: "#000",
                    borderRadius: 1,
                    overflow: "hidden",
                    minHeight: "400px",
                  }}
                >
                  {depthPreviewActive && depthPreviewCamera ? (
                    <img
                      src={commandsAPI.getPreviewUrl(
                        selectedCart,
                        depthPreviewCamera,
                      )}
                      alt="Depth camera preview"
                      style={{
                        maxWidth: "100%",
                        maxHeight: "600px",
                        objectFit: "contain",
                      }}
                      onError={(e) => {
                        console.error("Depth preview stream error:", e);
                        setSnackbar({
                          open: true,
                          message: "Failed to load depth preview stream",
                          severity: "error",
                        });
                      }}
                    />
                  ) : (
                    <Typography variant="body2" color="textSecondary">
                      Depth preview not active
                    </Typography>
                  )}
                </Box>
                <Box sx={{ mt: 2, display: "flex", gap: 1 }}>
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<WatchIcon />}
                    onClick={async () => {
                      if (cameras.depth_camera?.camera_id) {
                        const cameraId =
                          cameras.depth_camera?.camera_id.toLowerCase();
                        try {
                          await handleSendCommand("watch_preview", cameraId);
                          setDepthPreviewActive(true);
                          setDepthPreviewCamera(cameraId);
                        } catch (err) {
                          // Error already handled in handleSendCommand
                        }
                      }
                    }}
                    disabled={
                      commandLoading ||
                      depthPreviewActive ||
                      areAnyCamerasDisconnected()
                    }
                    color="primary"
                  >
                    Start Depth Preview
                  </Button>
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={<StopWatchIcon />}
                    onClick={async () => {
                      if (
                        cameras.depth_camera?.camera_id &&
                        depthPreviewCamera
                      ) {
                        try {
                          await handleSendCommand(
                            "stop_watch_preview",
                            depthPreviewCamera,
                          );
                          setDepthPreviewActive(false);
                          setDepthPreviewCamera(null);
                        } catch (err) {
                          // Error already handled in handleSendCommand
                        }
                      }
                    }}
                    disabled={
                      commandLoading ||
                      !depthPreviewActive ||
                      areAnyCamerasDisconnected()
                    }
                    color="error"
                  >
                    Stop
                  </Button>
                </Box>
              </StatusCard>
            </Grid>

            {/* RGB Preview */}
            <Grid item width="50%">
              <StatusCard
                title={
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 0.5,
                    }}
                  >
                    <Typography variant="h6" component="span">
                      RGB Preview
                    </Typography>
                    <IconButton
                      size="small"
                      onClick={() => setPtzMenuOpen((o) => !o)}
                      disabled={!cameras.rgb_camera?.is_connected}
                      title={
                        ptzMenuOpen ? "Close PTZ controls" : "Open PTZ controls"
                      }
                      color={ptzMenuOpen ? "primary" : "default"}
                    >
                      {ptzMenuOpen ? "Hide Controls" : "Show Controls"}
                      {ptzMenuOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                    </IconButton>
                  </Box>
                }
              >
                <Box
                  sx={{
                    width: "100%",
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    backgroundColor: "#000",
                    borderRadius: 1,
                    overflow: "hidden",
                    minHeight: "400px",
                  }}
                >
                  {rgbPreviewActive && rgbPreviewCamera ? (
                    <img
                      src={commandsAPI.getPreviewUrl(
                        selectedCart,
                        rgbPreviewCamera,
                      )}
                      alt="RGB camera preview"
                      style={{
                        maxWidth: "100%",
                        maxHeight: "600px",
                        objectFit: "contain",
                      }}
                      onError={(e) => {
                        console.error("RGB preview stream error:", e);
                        setSnackbar({
                          open: true,
                          message: "Failed to load RGB preview stream",
                          severity: "error",
                        });
                      }}
                    />
                  ) : (
                    <Typography variant="body2" color="textSecondary">
                      RGB preview not active
                    </Typography>
                  )}
                </Box>
                <Box sx={{ mt: 2, display: "flex", gap: 1 }}>
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<WatchIcon />}
                    onClick={async () => {
                      if (cameras.rgb_camera?.camera_id) {
                        const cameraId =
                          cameras.rgb_camera?.camera_id.toLowerCase();
                        try {
                          await handleSendCommand("watch_preview", cameraId);
                          setRgbPreviewActive(true);
                          setRgbPreviewCamera(cameraId);
                        } catch (err) {
                          // Error already handled in handleSendCommand
                        }
                      }
                    }}
                    disabled={
                      commandLoading ||
                      rgbPreviewActive ||
                      areAnyCamerasDisconnected()
                    }
                    color="primary"
                  >
                    Start RGB Preview
                  </Button>
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={<StopWatchIcon />}
                    onClick={async () => {
                      if (cameras.rgb_camera?.camera_id && rgbPreviewCamera) {
                        try {
                          await handleSendCommand(
                            "stop_watch_preview",
                            rgbPreviewCamera,
                          );
                          setRgbPreviewActive(false);
                          setRgbPreviewCamera(null);
                        } catch (err) {
                          // Error already handled in handleSendCommand
                        }
                      }
                    }}
                    disabled={
                      commandLoading ||
                      !rgbPreviewActive ||
                      areAnyCamerasDisconnected()
                    }
                    color="error"
                  >
                    Stop
                  </Button>
                </Box>
              </StatusCard>
            </Grid>
          </Grid>

          {/* System Cleanup History */}
          {folderCleanup && Object.keys(folderCleanup).length > 0 && (
            <Card sx={{ mb: 2 }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  System Cleanup History
                </Typography>

                {/* Summary Cards */}
                <Grid container spacing={2} sx={{ mb: 3 }}>
                  <Grid item xs={12} sm={6} md={3}>
                    <StatCard
                      title="Total Attempts"
                      value={folderCleanup.total_attempts || 0}
                      icon={<CheckIcon />}
                      color="#000000"
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <StatCard
                      title="Removed"
                      value={folderCleanup.total_removed || 0}
                      icon={<DeleteIcon />}
                      color="success"
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <StatCard
                      title="Not Removed"
                      value={folderCleanup.total_not_removed || 0}
                      icon={<BlockIcon />}
                      color="warning"
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <StatCard
                      title="Failed"
                      value={folderCleanup.total_failed || 0}
                      icon={<ErrorIcon />}
                      color="error"
                      size="small"
                    />
                  </Grid>
                </Grid>

                {/* All Removed Folders Section */}
                {uniqueRemovedFolders.length > 0 && (
                  <Box sx={{ mb: 3 }}>
                    <Typography
                      variant="subtitle1"
                      gutterBottom
                      sx={{ fontWeight: "bold", mb: 2 }}
                    >
                      All Removed Date Folders ({uniqueRemovedFolders.length})
                    </Typography>
                    <Box
                      sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 1,
                        p: 2,
                        backgroundColor: "background.paper",
                        border: "1px solid",
                        borderColor: "divider",
                        borderRadius: 1,
                        maxHeight: "300px",
                        overflowY: "auto",
                      }}
                    >
                      {uniqueRemovedFolders.map((folder, index) => (
                        <Chip
                          key={`removed-folder-${index}`}
                          label={folder}
                          size="small"
                          color="success"
                          variant="outlined"
                        />
                      ))}
                    </Box>
                  </Box>
                )}

                {/* Cleanup History DataGrid */}
                {rows.length > 0 ? (
                  <Paper sx={{ width: "100%", height: 400 }}>
                    <DataGrid
                      rows={rows}
                      columns={columns}
                      initialState={{
                        pagination: {
                          paginationModel: { pageSize: 5 },
                        },
                      }}
                      pageSizeOptions={[5, 10, 25]}
                      disableRowSelectionOnClick
                      getRowHeight={() => "auto"}
                      sx={{
                        "& .MuiDataGrid-cell": {
                          py: 1,
                        },
                      }}
                    />
                  </Paper>
                ) : (
                  <Alert severity="info">No cleanup history available</Alert>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}

      <Dialog
        open={Boolean(controlConfirm)}
        onClose={() => setControlConfirm(null)}
        aria-labelledby="control-panel-confirm-title"
      >
        <DialogTitle id="control-panel-confirm-title">
          {controlConfirm?.title}
        </DialogTitle>
        <DialogContent>
          <DialogContentText component="div">
            {controlConfirm?.message}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setControlConfirm(null)}>Cancel</Button>
          <Button
            onClick={handleConfirmControlPanel}
            variant="contained"
            color={controlConfirm?.confirmColor || "primary"}
            autoFocus
          >
            {controlConfirm?.confirmLabel ?? "Confirm"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar for loading state */}
      <Snackbar
        open={commandLoading}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert severity="info" sx={{ width: "100%" }} icon={false}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
            <CircularProgress size={20} />
            <Typography>Processing command...</Typography>
          </Box>
        </Alert>
      </Snackbar>

      {/* Snackbar for command feedback */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={handleCloseSnackbar}
          severity={snackbar.severity}
          sx={{ width: "100%" }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default SystemStatus;
