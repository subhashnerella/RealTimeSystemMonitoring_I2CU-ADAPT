import React, { useState, useEffect, useMemo } from "react";
import {
  Paper,
  Typography,
  Box,
  CircularProgress,
  Alert,
  Chip,
  Grid,
  Card,
  CardContent,
  LinearProgress,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from "@mui/material";
import {
  CheckCircle as CompletedIcon,
  Error as ErrorIcon,
  PlayArrow as RunningIcon,
  ExpandMore as ExpandMoreIcon,
  Task as TaskIcon,
  Pending as PendingIcon,
  Videocam as CameraIcon,
  FolderZip as ZipIcon,
  Sensors as ThunderboardIcon,
} from "@mui/icons-material";
import { DataGrid } from "@mui/x-data-grid";
import dayjs from "dayjs";
import { monitoringAPI } from "../services/api";
import CartSelector from "./CartSelector";
import { StatCard } from "./common/StatCard";

function Tasks({ data: propData, selectedCart, setSelectedCart }) {
  const [tasks, setTasks] = useState(propData || {});
  const [loading, setLoading] = useState(!propData);
  const [error, setError] = useState(null);
  const [currentTime, setCurrentTime] = useState(Date.now());

  useEffect(() => {
    // If data is provided as prop, use it and don't fetch
    if (propData) {
      //remove _mongodb_timestamp from propData
      const { _mongodb_timestamp, ...rest } = propData;
      setTasks(rest);
      setLoading(false);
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
        const taskData = await monitoringAPI.getCartTasks(selectedCart);
        setTasks(taskData || {});
        setError(null);
      } catch (err) {
        // Check if it's a 404 (not found) error
        if (err.response?.status === 404) {
          setError(null);
          setTasks({});
        } else {
          setError(err.message);
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [propData, selectedCart]);

  // Update current time every second for processing tasks
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const getAverageProcessingTime = (taskList, taskType) => {
    const taskLength = 10;
    const totalProcessingTime = taskList
      .filter((task) => task.task_type === taskType)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
      .slice(0, taskLength)
      .reduce((acc, task) => {
        return acc + (task.processing_time_seconds || 0);
      }, 0);
    return (totalProcessingTime / taskLength).toFixed(2);
  };

  if (loading && Object.keys(tasks).length === 0) {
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
    return <Alert severity="error">Error loading tasks: {error}</Alert>;
  }

  const taskList = Object.values(tasks);
  const taskCounts = taskList.reduce(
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

  const getStatusIcon = (status) => {
    switch (status) {
      case "completed":
        return <CompletedIcon color="success" />;
      case "processing":
        return <RunningIcon color="warning" />;
      case "pending":
        return <PendingIcon color="info" />;
      case "failed":
        return <ErrorIcon color="error" />;
      default:
        return null;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "completed":
        return "success";
      case "processing":
        return "warning";
      case "pending":
        return "info";
      case "failed":
        return "error";
      default:
        return "default";
    }
  };

  const extractTimestampFromFilePath = (filePath) => {
    if (!filePath || typeof filePath !== "string") {
      return null;
    }

    // Supports names like: 2026-04-15_14-27-20 or 2026-04-15_14-27-23.flv
    const match = filePath.match(/(\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})-(\d{2})/);
    if (!match) {
      return null;
    }

    const [, datePart, hours, minutes, seconds] = match;
    const parsed = dayjs(
      `${datePart} ${hours}:${minutes}:${seconds}`,
      "YYYY-MM-DD HH:mm:ss",
    );

    return parsed.isValid() ? parsed.valueOf() : null;
  };

  // Define DataGrid columns
  const columns = [
    {
      field: "status",
      headerName: "Status",
      align: "center",
      headerAlign: "center",
      width: 150,
      renderCell: (params) => (
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            gap: 1,
          }}
        >
          {getStatusIcon(params.value)}
          <Chip
            label={params.value || "unknown"}
            color={getStatusColor(params.value)}
            size="small"
          />
        </Box>
      ),
    },
    {
      field: "task_type",
      headerName: "Task Type",
      align: "center",
      headerAlign: "center",
      width: 150,
      renderCell: (params) => {
        const taskType = params.value || "Unknown";
        let chipProps = {
          label: taskType,
          size: "small",
        };

        if (taskType === "RGB") {
          chipProps.color = "primary";
        } else if (taskType === "Depth") {
          chipProps.color = "secondary";
        } else if (taskType === "Accelerometer") {
          chipProps.sx = { backgroundColor: "#009688", color: "white" };
        } else if (taskType === "Zip Depth") {
          chipProps.sx = { backgroundColor: "#ff9800", color: "white" };
        }

        return <Chip {...chipProps} />;
      },
    },
    {
      field: "created_at",
      headerName: "Created At",
      align: "center",
      headerAlign: "center",
      width: 200,
      renderCell: (params) => {
        return (
          <Chip
            label={dayjs(params.value).format("YYYY-MM-DD HH:mm:ss")}
            color="primary"
            size="small"
          />
        );
      },
    },
    {
      field: "completed_at",
      headerName: "Completed At",
      align: "center",
      headerAlign: "center",
      width: 200,
      renderCell: (params) => {
        if (params.value) {
          return (
            <Chip
              label={dayjs(params.value).format("YYYY-MM-DD HH:mm:ss")}
              color="success"
              size="small"
            />
          );
        }
        if (params.row.status === "processing") {
          return <Chip label="Processing" color="warning" size="small" />;
        } else return <Chip label="N/A" color="error" size="small" />;
      },
    },
    {
      field: "file_path",
      headerName: "File Path",
      align: "center",
      headerAlign: "center",
      flex: 1,
      renderCell: (params) => {
        if (params.value) {
          return (
            <Chip
              sx={{
                height: "auto",
                "& .MuiChip-label": {
                  display: "block",
                  whiteSpace: "normal",
                },
              }}
              label={params.value}
              color="primary"
              size="small"
            />
          );
        }
        return <Chip label="N/A" color="error" size="small" />;
      },
    },
    {
      field: "processing_time_seconds",
      headerName: "Processing Time",
      align: "center",
      headerAlign: "center",
      flex: 1,
      renderCell: (params) => {
        const row = params.row;
        if (row.status === "pending") {
          return (
            <Chip
              label="Pending (not counting yet)"
              color="info"
              size="small"
            />
          );
        }

        if (row.status === "processing" && (row.started_at || row.created_at)) {
          const timerStart = row.started_at || row.created_at;
          // Use currentTime state to trigger re-render every second
          const elapsedSeconds = dayjs(currentTime).diff(
            dayjs(timerStart),
            "second",
            true,
          );
          const averageProcessingTime = getAverageProcessingTime(
            taskList,
            row.task_type,
          );
          return (
            <>
              <LinearProgress
                variant="determinate"
                value={
                  (elapsedSeconds / averageProcessingTime) * 100 > 100
                    ? 99
                    : (elapsedSeconds / averageProcessingTime) * 100
                }
                sx={{ mb: 0.5 }}
                color="warning"
              />
              <Chip
                label={`${((elapsedSeconds / averageProcessingTime) * 100 > 100
                  ? 99
                  : (elapsedSeconds / averageProcessingTime) * 100
                ).toFixed(2)}% --- ${elapsedSeconds.toFixed(2)}s (${(
                  elapsedSeconds / 60
                ).toFixed(2)} min)`}
                color="warning"
                size="small"
              />
              <Chip
                sx={{ marginTop: 1 }}
                label={`Average ProcessingTime: ${averageProcessingTime}s`}
                color="warning"
                size="small"
              />
            </>
          );
        }
        // For other statuses, show the backend-provided processing time
        return row.processing_time_seconds ? (
          <>
            <LinearProgress
              variant="determinate"
              value={100}
              sx={{ mb: 0.5 }}
              color="success"
            />
            <Chip
              label={`100% --- ${row.processing_time_seconds.toFixed(2)}s (${(
                row.processing_time_seconds / 60
              ).toFixed(2)} min)`}
              color="success"
              size="small"
            />
          </>
        ) : (
          <Chip label="N/A" color="error" size="small" />
        );
      },
    },
    {
      field: "details",
      headerName: "Details",
      align: "center",
      headerAlign: "center",
      sortable: false,
      flex: 1,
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
              {params.row.id && (
                <Box>
                  <Typography variant="caption" color="textSecondary">
                    Task ID:
                  </Typography>
                  <Typography variant="body2">{params.row.id}</Typography>
                </Box>
              )}
              {params.row.task_type && (
                <Box>
                  <Typography variant="caption" color="textSecondary">
                    Task Type:
                  </Typography>
                  <Typography variant="body2">
                    {params.row.task_type}
                  </Typography>
                </Box>
              )}
              {params.row.file_path && (
                <Box>
                  <Typography variant="caption" color="textSecondary">
                    File Path:
                  </Typography>
                  <Typography variant="body2" sx={{ wordBreak: "break-all" }}>
                    {params.row.file_path}
                  </Typography>
                </Box>
              )}
              {params.row.result && (
                <Box>
                  <Typography variant="caption" color="textSecondary">
                    Result:
                  </Typography>
                  <Typography
                    variant="body2"
                    component="pre"
                    sx={{ fontSize: "0.75rem" }}
                  >
                    {JSON.stringify(params.row.result, null, 2)}
                  </Typography>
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
              {params.row.started_at && (
                <Typography variant="caption" color="textSecondary">
                  Started:{" "}
                  {dayjs(params.row.started_at).format("YYYY-MM-DD HH:mm:ss")}
                </Typography>
              )}
              {params.row.completed_at && (
                <Typography variant="caption" color="textSecondary">
                  Completed:{" "}
                  {dayjs(params.row.completed_at).format("YYYY-MM-DD HH:mm:ss")}
                </Typography>
              )}
            </Box>
          </AccordionDetails>
        </Accordion>
      ),
    },
  ];
  // Prepare rows for DataGrid
  const rows = useMemo(() => {
    const sortedRows = taskList
      .sort((a, b) => {
        // Sort by created_at descending (newest first)
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return timeB - timeA;
      })
      .map((task, index) => ({
        ...task,
        // Use task.id if available, otherwise create a unique ID
        id: task.id || `task-${index}-${task.created_at}`,
      }));

    let currentGroupId = -1;
    let previousTimestamp = null;

    return sortedRows.map((row) => {
      const currentTimestamp = extractTimestampFromFilePath(row.file_path);
      const withinTenSeconds =
        previousTimestamp !== null &&
        currentTimestamp !== null &&
        Math.abs(currentTimestamp - previousTimestamp) <= 10 * 1000;

      if (!withinTenSeconds) {
        currentGroupId += 1;
      }

      previousTimestamp = currentTimestamp;

      return {
        ...row,
        rowColorGroup: currentGroupId,
      };
    });
  }, [taskList]);

  return (
    <Box sx={{ width: "100%", overflow: "hidden" }}>
      <Typography variant="h4" gutterBottom>
        AI Processing Tasks
      </Typography>

      {!propData && (
        <CartSelector
          selectedCart={selectedCart}
          onSelectCart={setSelectedCart}
        />
      )}

      {!selectedCart && !propData ? (
        <Alert severity="info">Please select a cart to view tasks</Alert>
      ) : (
        <>
          {/* Summary Cards */}
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <StatCard
              title="Total Tasks"
              value={taskList.length}
              icon={<TaskIcon />}
              color="#000000"
              size="small"
            />
            <StatCard
              title="Completed"
              value={taskCounts.completed}
              icon={<CompletedIcon />}
              color="success"
              size="small"
            />
            <StatCard
              title="Processing"
              value={taskCounts.processing || 0}
              icon={<PendingIcon />}
              color="warning"
              size="small"
            />

            <StatCard
              title="Pending"
              value={taskCounts.pending || 0}
              icon={<PendingIcon />}
              color="info"
              size="small"
            />
            <StatCard
              title="Failed"
              value={taskCounts.failed || 0}
              icon={<ErrorIcon />}
              color="error"
              size="small"
            />
            <StatCard
              title="Depth"
              value={taskCounts.depth || 0}
              icon={<CameraIcon />}
              color="primary"
              size="small"
            />
            <StatCard
              title="RGB"
              value={taskCounts.rgb || 0}
              icon={<CameraIcon />}
              color="secondary"
              size="small"
            />
            <StatCard
              title="Accelerometer"
              value={taskCounts.accelerometer || 0}
              icon={<ThunderboardIcon />}
              color="#009688"
              size="small"
            />
            <StatCard
              title="Zip Depth"
              value={taskCounts.zipDepth || 0}
              icon={<ZipIcon />}
              color="#ff9800"
              size="small"
            />
          </Grid>

          {/* Tasks DataGrid */}
          {taskList.length > 0 ? (
            <Paper sx={{ width: "100%", height: 800 }}>
              <DataGrid
                rows={rows}
                columns={columns}
                initialState={{
                  pagination: {
                    paginationModel: { pageSize: 10 },
                  },
                }}
                pageSizeOptions={[5, 10, 25, 50, 100]}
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
            <Card>
              <CardContent>
                <Typography variant="body1" color="textSecondary">
                  No tasks available
                </Typography>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </Box>
  );
}

export default Tasks;
