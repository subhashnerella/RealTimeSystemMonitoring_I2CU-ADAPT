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
  TextField,
} from "@mui/material";
import {
  CheckCircle as CompletedIcon,
  PlayArrow as ProcessingIcon,
  Error as FailedIcon,
  Task as TaskIcon,
} from "@mui/icons-material";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts";
import dayjs from "dayjs";
import { monitoringAPI } from "../services/api";
import { StatCard } from "./common/StatCard";

function DailyTasksChart({
  selectedCart = null,
  providedCarts,
  prefetchedTasksByCartId,
}) {
  const [dailyData, setDailyData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [chartType, setChartType] = useState("stacked"); // 'line' or 'bar' or 'stacked'
  const [allCarts, setAllCarts] = useState([]);
  const [filterCart, setFilterCart] = useState(selectedCart || "all");
  const [visibleSeries, setVisibleSeries] = useState({
    completed: true,
    processing: true,
    failed: true,
  });
  // Set startDate to 6 days ago and endDate to today for "last week" window
  const [startDate, setStartDate] = useState(
    dayjs().subtract(6, "day").format("YYYY-MM-DD"),
  );
  const [endDate, setEndDate] = useState(dayjs().format("YYYY-MM-DD"));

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

  useEffect(() => {
    const fetchTasks = async () => {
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
            const taskList = Object.values(tasks || {});
            taskList.forEach((task) => {
              task.cart_id = filterCart;
            });
            allTasks = taskList;
          } else {
            const tasks = await monitoringAPI.getCartTasks(filterCart);
            const taskList = Object.values(tasks || {});
            taskList.forEach((task) => {
              task.cart_id = filterCart;
            });
            allTasks = taskList;
          }
        }

        // Filter tasks by date range if specified
        let filteredTasks = allTasks;
        if (startDate || endDate) {
          filteredTasks = allTasks.filter((task) => {
            if (!task.created_at) return false;
            const taskDate = dayjs(task.created_at).format("YYYY-MM-DD");
            if (startDate && taskDate < startDate) return false;
            if (endDate && taskDate > endDate) return false;
            return true;
          });
        }

        // Group tasks by day
        const tasksByDay = {};
        filteredTasks.forEach((task) => {
          if (task.created_at) {
            const date = dayjs(task.created_at).format("YYYY-MM-DD");
            if (!tasksByDay[date]) {
              tasksByDay[date] = {
                date,
                count: 0,
                completed: 0,
                processing: 0,
                pending: 0,
                failed: 0,
              };
            }
            tasksByDay[date].count += 1;
            const status = task.status || "unknown";
            if (tasksByDay[date][status] !== undefined) {
              tasksByDay[date][status] += 1;
            }
          }
        });

        // Convert to array and sort by date
        const dailyArray = Object.values(tasksByDay).sort((a, b) =>
          dayjs(a.date).diff(dayjs(b.date)),
        );

        // Determine the date range for filling missing dates
        let rangeStart, rangeEnd;
        if (startDate && endDate) {
          // Use selected date range
          rangeStart = dayjs(startDate);
          rangeEnd = dayjs(endDate);
        } else if (dailyArray.length > 0) {
          // Use data range if no date filter is set
          rangeStart = dayjs(dailyArray[0].date);
          rangeEnd = dayjs(dailyArray[dailyArray.length - 1].date);
        } else {
          setDailyData([]);
          return;
        }

        // Fill in missing dates with 0 counts (optional - for better visualization)
        const filledArray = [];
        let currentDate = rangeStart;

        while (
          currentDate.isBefore(rangeEnd) ||
          currentDate.isSame(rangeEnd, "day")
        ) {
          const dateStr = currentDate.format("YYYY-MM-DD");
          const existing = dailyArray.find((d) => d.date === dateStr);
          if (existing) {
            filledArray.push(existing);
          } else {
            filledArray.push({
              date: dateStr,
              count: 0,
              completed: 0,
              processing: 0,
              pending: 0,
              failed: 0,
            });
          }
          currentDate = currentDate.add(1, "day");
        }
        setDailyData(filledArray);
      } catch (err) {
        setError(err.message);
        setDailyData([]);
      } finally {
        setLoading(false);
      }
    };

    fetchTasks();
  }, [
    filterCart,
    startDate,
    endDate,
    providedCarts,
    prefetchedTasksByCartId,
  ]);

  const formatDate = (dateStr) => {
    return dayjs(dateStr).format("MMM DD");
  };

  const toggleSeries = (seriesKey) => {
    setVisibleSeries((prev) => ({
      ...prev,
      [seriesKey]: !prev[seriesKey],
    }));
  };

  const seriesConfig = [
    {
      key: "completed",
      label: "Completed",
      color: "#2e7d32",
      icon: <CompletedIcon sx={{ fontSize: 18, mr: 0.5 }} />,
    },
    {
      key: "processing",
      label: "Processing",
      color: "#ed6c02",
      icon: <ProcessingIcon sx={{ fontSize: 18, mr: 0.5 }} />,
    },
    {
      key: "failed",
      label: "Failed",
      color: "#d32f2f",
      icon: <FailedIcon sx={{ fontSize: 18, mr: 0.5 }} />,
    },
  ];

  if (loading && dailyData.length === 0) {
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
    return <Alert severity="error">Error loading task data: {error}</Alert>;
  }

  return (
    <Paper sx={{ p: 3 }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Daily Tasks Overview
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
          {/* <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth size="small">
              <InputLabel>Chart Type</InputLabel>
              <Select
                value={chartType}
                label="Chart Type"
                onChange={(e) => setChartType(e.target.value)}
              >
                <MenuItem value="line">Line Chart</MenuItem>
                <MenuItem value="bar">Bar Chart</MenuItem>
                <MenuItem value="stacked">Stacked Column Chart</MenuItem>
              </Select>
            </FormControl>
          </Grid> */}
          <Grid item xs={12} sm={6} md={2}>
            <TextField
              fullWidth
              size="small"
              label="Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{
                shrink: true,
              }}
              inputProps={{
                max: endDate || undefined,
              }}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <TextField
              fullWidth
              size="small"
              label="End Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{
                shrink: true,
              }}
              inputProps={{
                min: startDate || undefined,
              }}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Button
              fullWidth
              variant="outlined"
              size="small"
              onClick={() => {
                setStartDate(dayjs().subtract(6, "day").format("YYYY-MM-DD"));
                setEndDate(dayjs().format("YYYY-MM-DD"));
              }}
              sx={{ height: "40px" }}
            >
              Last Week
            </Button>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Button
              fullWidth
              variant="outlined"
              size="small"
              onClick={() => {
                setStartDate("");
                setEndDate("");
              }}
              sx={{ height: "40px" }}
            >
              Clear Dates
            </Button>
          </Grid>
        </Grid>
      </Box>

      {/* Custom Legend Buttons */}
      <Box sx={{ mb: 2, display: "flex", flexWrap: "wrap", gap: 1 }}>
        {seriesConfig.map((series) => (
          <Button
            key={series.key}
            variant={visibleSeries[series.key] ? "contained" : "outlined"}
            size="small"
            startIcon={series.icon}
            onClick={() => toggleSeries(series.key)}
            sx={{
              backgroundColor: visibleSeries[series.key]
                ? series.color
                : "transparent",
              color: visibleSeries[series.key] ? "white" : series.color,
              borderColor: series.color,
              "&:hover": {
                backgroundColor: visibleSeries[series.key]
                  ? series.color
                  : `${series.color}20`,
                borderColor: series.color,
              },
              textTransform: "none",
              fontWeight: visibleSeries[series.key] ? 600 : 400,
              fontFamily: "Roboto, Arial, sans-serif",
              fontSize: "14px",
            }}
          >
            {series.label}
          </Button>
        ))}
      </Box>

      {dailyData.length === 0 ? (
        <Alert severity="info" sx={{ mt: 2 }}>
          No task data available for the selected period.
        </Alert>
      ) : (
        <Box sx={{ width: "100%", height: 400 }}>
          <ResponsiveContainer width="100%" height="100%">
            {chartType === "line" ? (
              <LineChart
                data={dailyData}
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatDate}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                />
                <YAxis />
                <Tooltip
                  labelFormatter={(value) =>
                    dayjs(value).format("MMMM DD, YYYY")
                  }
                  formatter={(value, name) => {
                    const series = seriesConfig.find((s) => s.key === name);
                    return [value, series ? series.label : name];
                  }}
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
                {visibleSeries.completed && (
                  <Line
                    type="monotone"
                    dataKey="completed"
                    stroke={seriesConfig[0].color}
                    strokeWidth={2}
                    name="completed"
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                )}
                {visibleSeries.processing && (
                  <Line
                    type="monotone"
                    dataKey="processing"
                    stroke={seriesConfig[1].color}
                    strokeWidth={2}
                    name="processing"
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                )}
                {visibleSeries.failed && (
                  <Line
                    type="monotone"
                    dataKey="failed"
                    stroke={seriesConfig[2].color}
                    strokeWidth={2}
                    name="failed"
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                )}
              </LineChart>
            ) : chartType === "stacked" ? (
              <BarChart
                data={dailyData}
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatDate}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                />
                <YAxis />
                <Tooltip
                  labelFormatter={(value) =>
                    dayjs(value).format("MMMM DD, YYYY")
                  }
                  formatter={(value, name) => {
                    const series = seriesConfig.find((s) => s.key === name);
                    return [value, series ? series.label : name];
                  }}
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
                {visibleSeries.completed && (
                  <Bar
                    dataKey="completed"
                    fill={seriesConfig[0].color}
                    name="completed"
                    stackId="1"
                  />
                )}
                {visibleSeries.processing && (
                  <Bar
                    dataKey="processing"
                    fill={seriesConfig[1].color}
                    name="processing"
                    stackId="1"
                  />
                )}
                {visibleSeries.failed && (
                  <Bar
                    dataKey="failed"
                    fill={seriesConfig[2].color}
                    name="failed"
                    stackId="1"
                  />
                )}
              </BarChart>
            ) : (
              <BarChart
                data={dailyData}
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatDate}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                />
                <YAxis />
                <Tooltip
                  labelFormatter={(value) =>
                    dayjs(value).format("MMMM DD, YYYY")
                  }
                  formatter={(value, name) => {
                    const series = seriesConfig.find((s) => s.key === name);
                    return [value, series ? series.label : name];
                  }}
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
                {visibleSeries.completed && (
                  <Bar
                    dataKey="completed"
                    fill={seriesConfig[0].color}
                    name="completed"
                  />
                )}
                {visibleSeries.processing && (
                  <Bar
                    dataKey="processing"
                    fill={seriesConfig[1].color}
                    name="processing"
                  />
                )}
                {visibleSeries.failed && (
                  <Bar
                    dataKey="failed"
                    fill={seriesConfig[2].color}
                    name="failed"
                  />
                )}
              </BarChart>
            )}
          </ResponsiveContainer>
        </Box>
      )}
    </Paper>
  );
}

export default DailyTasksChart;
