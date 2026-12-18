import React, { useState, useEffect } from "react";
import {
  Paper,
  Typography,
  Box,
  CircularProgress,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Button,
  ButtonGroup,
  TextField,
} from "@mui/material";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Brush,
  Legend,
} from "recharts";
import dayjs from "dayjs";
import { monitoringAPI } from "../services/api";

function TaskProcessingTimeChart({
  selectedCart = null,
  providedCarts,
  prefetchedTasksByCartId,
}) {
  const toDateTimeLocalValue = (value) => dayjs(value).format("YYYY-MM-DDTHH:mm");
  const now = dayjs();
  const [chartData, setChartData] = useState([]);
  const [allTaskRecords, setAllTaskRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [allCarts, setAllCarts] = useState([]);
  const [filterCart, setFilterCart] = useState(selectedCart || "all");
  const [filterTaskType, setFilterTaskType] = useState("all");
  const [taskTypeOptions, setTaskTypeOptions] = useState([]);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [maxPoints, setMaxPoints] = useState(300);
  const [yScale, setYScale] = useState("linear");
  const [chartMode, setChartMode] = useState("dailyAvg");

  useEffect(() => {
    if (providedCarts !== undefined) {
      setAllCarts(providedCarts);
      return;
    }
    const fetchCarts = async () => {
      try {
        const data = await monitoringAPI.getAllCarts();
        setAllCarts(data.carts || []);
      } catch (err) {
        console.error("Error fetching carts:", err);
      }
    };
    fetchCarts();
  }, [providedCarts]);

  const getTaskTimestamp = (task) =>
    task.created_at || task.started_at || task.start_time || task.timestamp;

  const getTaskType = (task) =>
    task.task_type ||
    task.ai_task_type ||
    task.task_name ||
    task.name ||
    task.category ||
    "unknown";

  const getDurationSeconds = (task) => {
    const durationSecondsCandidates = [
      task.processing_time_seconds,
      task.processing_duration_seconds,
      task.duration_seconds,
      task.used_time_seconds,
      task.elapsed_seconds,
    ];
    for (const value of durationSecondsCandidates) {
      const parsedValue =
        typeof value === "number" ? value : Number.parseFloat(value);
      if (
        Number.isFinite(parsedValue) &&
        Number.isFinite(parsedValue) &&
        parsedValue >= 0
      ) {
        return parsedValue;
      }
    }

    const durationMsCandidates = [
      task.processing_time_ms,
      task.processing_duration_ms,
      task.duration_ms,
      task.used_time_ms,
      task.elapsed_ms,
    ];
    for (const value of durationMsCandidates) {
      const parsedValue =
        typeof value === "number" ? value : Number.parseFloat(value);
      if (
        Number.isFinite(parsedValue) &&
        Number.isFinite(parsedValue) &&
        parsedValue >= 0
      ) {
        return parsedValue / 1000;
      }
    }

    return null;
  };

  const getTaskColor = (taskType) => {
    const normalized = String(taskType || "unknown").toLowerCase().trim();
    // Match task type colors used in Tasks.jsx.
    if (normalized === "rgb") return "#1976d2"; // primary
    if (normalized === "depth") return "#9c27b0"; // secondary
    if (normalized === "accelerometer") return "#009688";
    if (normalized === "zip depth") return "#ff9800";

    const colors = [
      "#2e7d32",
      "#ed6c02",
      "#d32f2f",
      "#00838f",
      "#6d4c41",
      "#455a64",
    ];
    const typeAsString = String(taskType || "unknown");
    let hash = 0;
    for (let i = 0; i < typeAsString.length; i += 1) {
      hash = (hash << 5) - hash + typeAsString.charCodeAt(i);
      hash |= 0;
    }
    const index = Math.abs(hash) % colors.length;
    return colors[index];
  };

  const getTaskTypeDataKey = (taskType) =>
    `type_${String(taskType || "unknown").replace(/[^a-zA-Z0-9]/g, "_")}`;

  const downsampleRecords = (records, limit) => {
    if (!Array.isArray(records) || records.length <= limit) {
      return records;
    }
    const sampled = [];
    const step = (records.length - 1) / (limit - 1);
    for (let i = 0; i < limit; i += 1) {
      const index = Math.round(i * step);
      sampled.push(records[index]);
    }
    return sampled;
  };

  // Keep rare task types visible when downsampling.
  const downsampleRecordsByType = (records, limit) => {
    if (!Array.isArray(records) || records.length <= limit) {
      return records;
    }

    const groups = records.reduce((acc, record) => {
      const key = record.taskType || "unknown";
      if (!acc[key]) acc[key] = [];
      acc[key].push(record);
      return acc;
    }, {});

    const groupEntries = Object.entries(groups);
    const total = records.length;
    const minPerType = 2;
    const quotas = {};

    let assigned = 0;
    groupEntries.forEach(([taskType, group]) => {
      const proportional = Math.floor((group.length / total) * limit);
      const quota = Math.min(group.length, Math.max(minPerType, proportional));
      quotas[taskType] = quota;
      assigned += quota;
    });

    // If we exceed the limit, reduce from largest groups first.
    if (assigned > limit) {
      const reducibleTypes = [...groupEntries]
        .sort((a, b) => b[1].length - a[1].length)
        .map(([taskType]) => taskType);
      let overBy = assigned - limit;
      let idx = 0;
      while (overBy > 0 && reducibleTypes.length > 0) {
        const taskType = reducibleTypes[idx % reducibleTypes.length];
        if (quotas[taskType] > minPerType) {
          quotas[taskType] -= 1;
          overBy -= 1;
        }
        idx += 1;
        if (idx > 10000) break;
      }
    } else if (assigned < limit) {
      // If we have spare budget, give extra samples to large groups.
      let remaining = limit - assigned;
      const expandableTypes = [...groupEntries]
        .sort((a, b) => b[1].length - a[1].length)
        .map(([taskType]) => taskType);
      let idx = 0;
      while (remaining > 0 && expandableTypes.length > 0) {
        const taskType = expandableTypes[idx % expandableTypes.length];
        const maxAllowed = groups[taskType].length;
        if (quotas[taskType] < maxAllowed) {
          quotas[taskType] += 1;
          remaining -= 1;
        }
        idx += 1;
        if (idx > 10000) break;
      }
    }

    const merged = [];
    groupEntries.forEach(([taskType, group]) => {
      const sampledGroup = downsampleRecords(group, quotas[taskType] || group.length);
      merged.push(...sampledGroup);
    });

    return merged.sort((a, b) => a.timestampSort - b.timestampSort);
  };

  useEffect(() => {
    const fetchTaskProcessingTime = async () => {
      if (filterCart === "all" && prefetchedTasksByCartId === null) {
        setLoading(true);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        let allTasks = [];

        if (filterCart === "all") {
          const carts =
            providedCarts !== undefined
              ? providedCarts
              : (await monitoringAPI.getAllCarts()).carts || [];

          if (
            prefetchedTasksByCartId !== undefined &&
            prefetchedTasksByCartId !== null
          ) {
            for (const cart of carts) {
              const tasks = prefetchedTasksByCartId[cart.cart_id] ?? {};
              const taskList = Object.values(tasks || {});
              taskList.forEach((task) => {
                task.cart_id = cart.cart_id;
              });
              allTasks = allTasks.concat(taskList);
            }
          } else {
            const chunks = await Promise.all(
              carts.map(async (cart) => {
                try {
                  const tasks = await monitoringAPI.getCartTasks(cart.cart_id);
                  const taskList = Object.values(tasks || {});
                  taskList.forEach((task) => {
                    task.cart_id = cart.cart_id;
                  });
                  return taskList;
                } catch (err) {
                  console.warn(
                    `Error fetching tasks for cart ${cart.cart_id}:`,
                    err,
                  );
                  return [];
                }
              }),
            );
            allTasks = chunks.flat();
          }
        } else {
          if (
            prefetchedTasksByCartId !== undefined &&
            prefetchedTasksByCartId !== null &&
            prefetchedTasksByCartId[filterCart] !== undefined
          ) {
            const tasks = prefetchedTasksByCartId[filterCart];
            allTasks = Object.values(tasks || {});
            allTasks.forEach((task) => {
              task.cart_id = filterCart;
            });
          } else {
            const tasks = await monitoringAPI.getCartTasks(filterCart);
            allTasks = Object.values(tasks || {});
          }
        }

        const tasksWithDuration = allTasks
          .map((task) => {
            const durationSeconds = getDurationSeconds(task);
            if (durationSeconds === null) return null;
            const taskTimestamp = getTaskTimestamp(task);
            const timestampValue = dayjs(taskTimestamp);
            return {
              taskId: task.task_id || task.id || "unknown",
              cartId: task.cart_id || task.icu_cart_id || "unknown",
              taskType: getTaskType(task),
              timestamp: taskTimestamp || null,
              timestampSort: timestampValue.isValid()
                ? timestampValue.valueOf()
                : Number.MAX_SAFE_INTEGER,
              durationSeconds,
            };
          })
          .filter(Boolean);

        tasksWithDuration.sort((a, b) => a.timestampSort - b.timestampSort);
        const taskTypes = [
          ...new Set(tasksWithDuration.map((task) => task.taskType)),
        ];
        setTaskTypeOptions(taskTypes);
        setAllTaskRecords(tasksWithDuration);
      } catch (err) {
        setError(err.message);
        setAllTaskRecords([]);
        setTaskTypeOptions([]);
        setChartData([]);
      } finally {
        setLoading(false);
      }
    };

    fetchTaskProcessingTime();
  }, [filterCart, providedCarts, prefetchedTasksByCartId]);

  useEffect(() => {
    const filteredRecords = allTaskRecords.filter((task) => {
      if (filterTaskType !== "all" && task.taskType !== filterTaskType) {
        return false;
      }

      // If date filter is set, only include tasks with valid timestamps in range.
      if (startTime || endTime) {
        if (!task.timestamp || !dayjs(task.timestamp).isValid()) {
          return false;
        }
        const taskTimestamp = dayjs(task.timestamp);
        if (startTime && taskTimestamp.isBefore(dayjs(startTime))) return false;
        if (endTime && taskTimestamp.isAfter(dayjs(endTime))) return false;
      }

      return true;
    });

    if (chartMode === "dailyAvg") {
      const groupedByDateAndType = {};
      filteredRecords.forEach((task) => {
        if (!task.timestamp || !dayjs(task.timestamp).isValid()) return;
        const date = dayjs(task.timestamp).format("YYYY-MM-DD");
        const typeKey = getTaskTypeDataKey(task.taskType);
        if (!groupedByDateAndType[date]) {
          groupedByDateAndType[date] = { date };
        }
        if (!groupedByDateAndType[date][`${typeKey}_sumSeconds`]) {
          groupedByDateAndType[date][`${typeKey}_sumSeconds`] = 0;
          groupedByDateAndType[date][`${typeKey}_count`] = 0;
        }
        groupedByDateAndType[date][`${typeKey}_sumSeconds`] += task.durationSeconds;
        groupedByDateAndType[date][`${typeKey}_count`] += 1;
      });

      const dailyAvgData = Object.entries(groupedByDateAndType)
        .sort((a, b) => dayjs(a[0]).diff(dayjs(b[0])))
        .map(([date, record]) => {
          const point = { date };
          Object.keys(record).forEach((key) => {
            if (!key.endsWith("_sumSeconds")) return;
            const baseKey = key.replace("_sumSeconds", "");
            const sum = record[key];
            const count = record[`${baseKey}_count`] || 0;
            if (count > 0) {
              point[baseKey] = Number(((sum / count) / 60).toFixed(2));
            }
          });
          return point;
        });

      setChartData(dailyAvgData);
      return;
    }

    const sampledRecords =
      maxPoints === "all"
        ? filteredRecords
        : downsampleRecordsByType(filteredRecords, maxPoints);
    const lineData = sampledRecords.map((task, index) => {
      const taskTypeKey = getTaskTypeDataKey(task.taskType);
      return {
        ...task,
        taskIndex: index + 1,
        durationMinutes: Number((task.durationSeconds / 60).toFixed(2)),
        taskColor: getTaskColor(task.taskType),
        [taskTypeKey]: Number((task.durationSeconds / 60).toFixed(2)),
      };
    });

    setChartData(lineData);
  }, [allTaskRecords, filterTaskType, startTime, endTime, maxPoints, chartMode]);

  if (loading && chartData.length === 0) {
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
    return (
      <Alert severity="error">Error loading processing time data: {error}</Alert>
    );
  }

  return (
    <Paper sx={{ p: 3 }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Task Processing Time Chart
        </Typography>
        <Grid container spacing={2} sx={{ mt: 1 }}>
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth size="small">
              <InputLabel>Cart Filter</InputLabel>
              <Select
                value={filterCart}
                label="Cart Filter"
                onChange={(e) => setFilterCart(e.target.value)}
              >
                <MenuItem value="all">All Carts</MenuItem>
                {allCarts.map((cart) => (
                  <MenuItem key={cart.cart_id} value={cart.cart_id}>
                    {cart.cart_id}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth size="small">
              <InputLabel>Task Type</InputLabel>
              <Select
                value={filterTaskType}
                label="Task Type"
                onChange={(e) => setFilterTaskType(e.target.value)}
              >
                <MenuItem value="all">All Task Types</MenuItem>
                {taskTypeOptions.map((taskType) => (
                  <MenuItem key={taskType} value={taskType}>
                    {taskType}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <TextField
              fullWidth
              size="small"
              label="Start Time"
              type="datetime-local"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              InputLabelProps={{ shrink: true }}
              inputProps={{ max: endTime || undefined }}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <TextField
              fullWidth
              size="small"
              label="End Time"
              type="datetime-local"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              InputLabelProps={{ shrink: true }}
              inputProps={{ min: startTime || undefined }}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Button
              fullWidth
              variant="outlined"
              size="small"
              onClick={() => {
                const currentTime = dayjs();
                setStartTime(toDateTimeLocalValue(currentTime.subtract(24, "hour")));
                setEndTime(toDateTimeLocalValue(currentTime));
              }}
              sx={{ height: "40px" }}
            >
              Last 24 Hours
            </Button>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Button
              fullWidth
              variant="outlined"
              size="small"
              onClick={() => {
                setStartTime("");
                setEndTime("");
              }}
              sx={{ height: "40px" }}
            >
              Clear Time
            </Button>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth sx={{ minWidth: "100px" }} size="small">
              <InputLabel>Max Points</InputLabel>
              <Select
                value={maxPoints}
                label="Max Points"
                onChange={(e) => {
                  const value = e.target.value;
                  setMaxPoints(value === "all" ? "all" : Number(value));
                }}
              >
                <MenuItem value={100}>100</MenuItem>
                <MenuItem value={300}>300</MenuItem>
                <MenuItem value={500}>500</MenuItem>
                <MenuItem value={1000}>1000</MenuItem>
                <MenuItem value="all">All Records</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth size="small">
              <InputLabel>Y Scale</InputLabel>
              <Select
                value={yScale}
                label="Y Scale"
                onChange={(e) => setYScale(e.target.value)}
              >
                <MenuItem value="linear">Linear</MenuItem>
                <MenuItem value="log">Log</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={12}>
            <ButtonGroup size="small" variant="outlined">
              <Button
                variant={chartMode === "raw" ? "contained" : "outlined"}
                onClick={() => setChartMode("raw")}
              >
                Raw Records
              </Button>
              <Button
                variant={chartMode === "dailyAvg" ? "contained" : "outlined"}
                onClick={() => setChartMode("dailyAvg")}
              >
                Daily Average
              </Button>
            </ButtonGroup>
          </Grid>
        </Grid>
      </Box>

      {chartData.length === 0 ? (
        <Alert severity="info" sx={{ mt: 2 }}>
          No task processing-time records available for the selected filters.
        </Alert>
      ) : (
        <Box sx={{ width: "100%", height: 400 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey={chartMode === "dailyAvg" ? "date" : "taskIndex"}
                tickFormatter={(value) =>
                  chartMode === "dailyAvg" ? dayjs(value).format("MM/DD") : value
                }
                label={{
                  value:
                    chartMode === "dailyAvg" ? "Date" : "Task Record #",
                  position: "insideBottom",
                  offset: -5,
                }}
              />
              <YAxis
                scale={yScale}
                domain={yScale === "log" ? [0.01, "auto"] : ["auto", "auto"]}
                allowDataOverflow={yScale === "log"}
                label={{
                  value: "Used Time (Minutes)",
                  angle: -90,
                  position: "insideLeft",
                }}
              />
              <Tooltip
                labelFormatter={(value) =>
                  chartMode === "dailyAvg"
                    ? dayjs(value).format("YYYY-MM-DD")
                    : `Task Record #${value}`
                }
                formatter={(value, name) => {
                  if (name.startsWith("type_")) {
                    return [`${value} min`, "Used Time"];
                  }
                  return [value, name];
                }}
                // Extra details in tooltip for raw task records.
                content={
                  chartMode === "dailyAvg"
                    ? undefined
                    : ({ active, payload, label }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const task = payload[0]?.payload;
                      return (
                        <Box
                          sx={{
                            backgroundColor: "rgba(255, 255, 255, 0.95)",
                            border: "1px solid #ccc",
                            borderRadius: "4px",
                            p: 1.5,
                            fontSize: "14px",
                            fontFamily: "Roboto, Arial, sans-serif",
                          }}
                        >
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            Task Record #{label}
                          </Typography>
                          <Typography variant="body2">
                            Used Time: {task.durationMinutes} min
                          </Typography>
                          <Typography variant="body2">
                            Task Type: {task.taskType}
                          </Typography>
                          <Typography variant="body2">Cart: {task.cartId}</Typography>
                          <Typography variant="body2">Task ID: {task.taskId}</Typography>
                          <Typography variant="body2">
                            Timestamp:{" "}
                            {task.timestamp
                              ? dayjs(task.timestamp).isValid()
                                ? dayjs(task.timestamp).format("YYYY-MM-DD HH:mm:ss")
                                : task.timestamp
                              : "N/A"}
                          </Typography>
                        </Box>
                      );
                    }
                }
                contentStyle={{
                  backgroundColor: "rgba(255, 255, 255, 0.95)",
                  border: "1px solid #ccc",
                  borderRadius: "4px",
                  fontSize: "14px",
                  fontFamily: "Roboto, Arial, sans-serif",
                  fontWeight: 500,
                }}
                labelStyle={{
                  fontSize: "14px",
                  fontFamily: "Roboto, Arial, sans-serif",
                  fontWeight: 600,
                  marginBottom: "4px",
                }}
              />
              <Legend />
              {(filterTaskType === "all" ? taskTypeOptions : [filterTaskType]).map(
                (taskType) => {
                  const taskTypeKey = getTaskTypeDataKey(taskType);
                  const taskColor = getTaskColor(taskType);
                  return (
                    <Line
                      key={taskTypeKey}
                      type="monotone"
                      dataKey={taskTypeKey}
                      stroke={taskColor}
                      strokeWidth={2.5}
                      name={taskType}
                      connectNulls
                      dot={chartData.length > 800 ? false : { r: 2 }}
                      activeDot={{ r: 6 }}
                    />
                  );
                },
              )}
              <Brush
                dataKey={chartMode === "dailyAvg" ? "date" : "taskIndex"}
                height={24}
                stroke="#8884d8"
                travellerWidth={10}
              />
            </LineChart>
          </ResponsiveContainer>
        </Box>
      )}
    </Paper>
  );
}

export default TaskProcessingTimeChart;
