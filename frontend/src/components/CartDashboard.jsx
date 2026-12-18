import React, { useState, useEffect, useRef } from "react";
import { Grid, Typography, Box, CircularProgress, Alert } from "@mui/material";
import {
  Person as PersonIcon,
  Task as TaskIcon,
  Videocam as CameraIcon,
  CheckCircle as CompletedIcon,
  Error as ErrorIcon,
  Pending as PendingIcon,
  CloudUpload as TransferIcon,
  AccessTime as TimeIcon,
  FolderZip as ZipIcon,
  Sensors as ThunderboardIcon,
  Storage as StorageIcon,
} from "@mui/icons-material";
import dayjs from "dayjs";
import { monitoringAPI } from "../services/api";
import CartSelector from "./CartSelector";
import { StatCard } from "./common/StatCard";

function CartDashboard({ data: propData, selectedCart, setSelectedCart }) {
  const [data, setData] = useState(propData || null);
  const [loading, setLoading] = useState(!propData);
  const [error, setError] = useState(null);
  const isInitialLoad = useRef(true);

  useEffect(() => {
    // Reset initial load flag when dependencies change
    isInitialLoad.current = true;

    // If data is provided as prop, use it and don't fetch
    if (propData) {
      setData(propData);
      setLoading(false);
      isInitialLoad.current = false;
      return;
    }

    // Don't fetch if no cart is selected
    if (!selectedCart) {
      setLoading(false);
      isInitialLoad.current = false;
      return;
    }

    const fetchData = async () => {
      try {
        // Only show loading on initial load
        if (isInitialLoad.current) {
          setLoading(true);
        }
        const cartData = await monitoringAPI.getCartStatus(selectedCart);
        // Transform the data structure to match component expectations
        const transformedData = {
          recording: cartData.status?.recording || {},
          current_patient: cartData.current_patient?.current_patient || {},
          file_transfers: cartData.file_transfers || {},
          tasks: cartData.tasks || {},
          last_updated: cartData.status?._mongodb_timestamp,
          local_storage: cartData.local_storage || {},
        };
        setData(transformedData);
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
        if (isInitialLoad.current) {
          setLoading(false);
          isInitialLoad.current = false;
        }
      }
    };

    fetchData();
  }, [propData, selectedCart]);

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
    return <Alert severity="error">Error loading data: {error}</Alert>;
  }

  const recording = data?.recording || {};
  const cameras = recording?.cameras || {};
  const currentPatient = data?.current_patient || {};
  const fileTransfers = data?.file_transfers || {};
  const tasks = data?.tasks || {};

  // Count tasks by status
  const taskCounts = Object.values(tasks).reduce(
    (acc, task) => {
      const status = task.status || "unknown";
      acc[status] = (acc[status] || 0) + 1;
      if (task.task_type === "Depth") {
        acc.depth = (acc.depth || 0) + 1;
      }
      if (task.task_type === "RGB") {
        acc.rgb = (acc.rgb || 0) + 1;
      }
      if (task.task_type === "Accelerometer") {
        acc.accelerometer = (acc.accelerometer || 0) + 1;
      }
      if (task.task_type === "Zip Depth") {
        acc.zipDepth = (acc.zipDepth || 0) + 1;
      }
      return acc;
    },
    {
      completed: 0,
      processing: 0,
      pending: 0,
      failed: 0,
      depth: 0,
      rgb: 0,
      accelerometer: 0,
      zipDepth: 0,
    },
  );

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Cart Dashboard
      </Typography>

      {!propData && (
        <CartSelector
          selectedCart={selectedCart}
          onSelectCart={setSelectedCart}
        />
      )}

      {!selectedCart && !propData ? (
        <Alert severity="info">Please select a cart to view dashboard</Alert>
      ) : (
        <>
          <Typography variant="body2" color="textSecondary" sx={{ mb: 3 }}>
            Last updated:{" "}
            {data?.last_updated
              ? dayjs(data.last_updated).format("YYYY-MM-DD HH:mm:ss")
              : "N/A"}
          </Typography>

          <Grid container spacing={3}>
            {/* Current Patient */}
            <Grid item xs={12} sm={6} md={3}>
              <StatCard
                title="Current Patient"
                value={currentPatient.patient_id || "None"}
                icon={<PersonIcon />}
                color="primary"
              />
            </Grid>

            {/* Recording Status */}
            <Grid item xs={12} sm={6} md={3}>
              <StatCard
                title="Recording Status"
                value={recording.any_recording ? "Active" : "Inactive"}
                icon={<CameraIcon />}
                color={recording.any_recording ? "success" : "error"}
              />
            </Grid>

            {/* Camera Status */}
            <Grid item xs={12} sm={6} md={3}>
              <StatCard
                title={`Depth Camera (${
                  cameras?.depth_camera?.camera_id || "N/A"
                })`}
                value={
                  cameras?.depth_camera?.is_connected
                    ? "Connected"
                    : "Disconnected"
                }
                icon={<CameraIcon />}
                color={
                  cameras?.depth_camera?.is_connected ? "success" : "error"
                }
              />
            </Grid>

            <Grid item xs={12} sm={6} md={3}>
              <StatCard
                title={`RGB Camera (${
                  cameras?.rgb_camera?.camera_id || "N/A"
                })`}
                value={
                  cameras?.rgb_camera?.is_connected
                    ? "Connected"
                    : "Disconnected"
                }
                icon={<CameraIcon />}
                color={cameras?.rgb_camera?.is_connected ? "success" : "error"}
              />
            </Grid>

            {/* Task Status Summary */}
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom sx={{ mb: 2 }}>
                Task Status Summary
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Total Tasks"
                    value={Object.keys(tasks).length}
                    icon={<TaskIcon />}
                    color="#000000"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Completed"
                    value={taskCounts.completed}
                    icon={<CompletedIcon />}
                    color="success"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Processing"
                    value={taskCounts.processing || 0}
                    icon={<PendingIcon />}
                    color="warning"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Failed"
                    value={taskCounts.failed || 0}
                    icon={<ErrorIcon />}
                    color="error"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Depth"
                    value={taskCounts.depth || 0}
                    icon={<CameraIcon />}
                    color="primary"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="RGB"
                    value={taskCounts.rgb || 0}
                    icon={<CameraIcon />}
                    color="secondary"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Accelerometer"
                    value={taskCounts.accelerometer || 0}
                    icon={<ThunderboardIcon />}
                    color="#009688"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Zip Depth"
                    value={taskCounts.zipDepth || 0}
                    icon={<ZipIcon />}
                    color="#ff9800"
                  />
                </Grid>
              </Grid>
            </Grid>

            {/* File Transfer Summary */}
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom sx={{ mb: 2 }}>
                File Transfer Summary
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Total Transfers"
                    value={data?.file_transfers?.total_transfers || 0}
                    icon={<TransferIcon />}
                    color="#000000"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Successful"
                    value={data?.file_transfers?.successful_transfers || 0}
                    icon={<CompletedIcon />}
                    color="success"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Transferring"
                    value={data?.file_transfers?.transferring_transfers || 0}
                    icon={<PendingIcon />}
                    color="warning"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Failed"
                    value={data?.file_transfers?.failed_transfers || 0}
                    icon={<ErrorIcon />}
                    color="error"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Last Updated"
                    value={
                      data?.last_updated
                        ? dayjs(data.last_updated).format("MM/DD/YYYY HH:mm")
                        : "N/A"
                    }
                    icon={<TimeIcon />}
                    color="primary"
                  />
                </Grid>
              </Grid>
            </Grid>

            {/* Local Storage Summary */}
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom sx={{ mb: 2 }}>
                Local Storage Summary
              </Typography>
              <Typography variant="body2" color="textSecondary" sx={{ mb: 3 }}>
                Local Storage Path: {data?.local_storage?.path || "N/A"}
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Total Space"
                    value={`${data?.local_storage?.total_GB || 0} GB`}
                    icon={<StorageIcon />}
                    color="#000000"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Free Space"
                    value={`${data?.local_storage?.free_GB || 0} GB`}
                    icon={<CompletedIcon />}
                    color="success"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Used Space"
                    value={`${data?.local_storage?.used_GB || 0} GB`}
                    icon={<ErrorIcon />}
                    color="error"
                  />
                </Grid>
                <Grid item xs={6} sm={4} md={3}>
                  <StatCard
                    title="Percentage Used"
                    value={`${data?.local_storage?.percent_used || 0}%`}
                    icon={<StorageIcon />}
                    color="primary"
                  />
                </Grid>
              </Grid>
            </Grid>
          </Grid>
        </>
      )}
    </Box>
  );
}

export default CartDashboard;
