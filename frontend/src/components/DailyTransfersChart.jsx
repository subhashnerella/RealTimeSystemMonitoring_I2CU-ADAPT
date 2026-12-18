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
  CheckCircle as SuccessIcon,
  Error as FailedIcon,
  PlayArrow as TransferringIcon,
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

function DailyTransfersChart({
  selectedCart = null,
  providedCarts,
  prefetchedTransfersByCartId,
}) {
  const [dailyData, setDailyData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [chartType, setChartType] = useState("stacked"); // 'line' or 'bar' or 'stacked'
  const [allCarts, setAllCarts] = useState([]);
  const [filterCart, setFilterCart] = useState(selectedCart || "all");
  const [visibleSeries, setVisibleSeries] = useState({
    successful: true,
    transferring: true,
    error: true,
  });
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
    const fetchTransfers = async () => {
      if (filterCart === "all" && prefetchedTransfersByCartId === null) {
        setLoading(true);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        let allTransfers = [];

        if (filterCart === "all") {
          const carts =
            providedCarts !== undefined
              ? providedCarts
              : (await monitoringAPI.getAllCarts()).carts || [];

          if (
            prefetchedTransfersByCartId !== undefined &&
            prefetchedTransfersByCartId !== null
          ) {
            for (const cart of carts) {
              const transferData =
                prefetchedTransfersByCartId[cart.cart_id] ?? {};
              const transferList = transferData?.history || [];
              transferList.forEach((transfer) => {
                transfer.cart_id = cart.cart_id;
              });
              allTransfers = allTransfers.concat(transferList);
            }
          } else {
            const chunks = await Promise.all(
              carts.map(async (cart) => {
                try {
                  const transferData = await monitoringAPI.getCartTransfers(
                    cart.cart_id,
                  );
                  const transferList = transferData?.history || [];
                  transferList.forEach((transfer) => {
                    transfer.cart_id = cart.cart_id;
                  });
                  return transferList;
                } catch (err) {
                  console.warn(
                    `Error fetching transfers for cart ${cart.cart_id}:`,
                    err,
                  );
                  return [];
                }
              }),
            );
            allTransfers = chunks.flat();
          }
        } else {
          if (
            prefetchedTransfersByCartId !== undefined &&
            prefetchedTransfersByCartId !== null &&
            prefetchedTransfersByCartId[filterCart] !== undefined
          ) {
            const transferData = prefetchedTransfersByCartId[filterCart];
            const transferList = transferData?.history || [];
            transferList.forEach((transfer) => {
              transfer.cart_id = filterCart;
            });
            allTransfers = transferList;
          } else {
            const transferData =
              await monitoringAPI.getCartTransfers(filterCart);
            const transferList = transferData?.history || [];
            transferList.forEach((transfer) => {
              transfer.cart_id = filterCart;
            });
            allTransfers = transferList;
          }
        }

        // Filter transfers by date range if specified
        let filteredTransfers = allTransfers;
        if (startDate || endDate) {
          filteredTransfers = allTransfers.filter((transfer) => {
            if (!transfer.timestamp) return false;
            const transferDate = dayjs(transfer.timestamp).format("YYYY-MM-DD");
            if (startDate && transferDate < startDate) return false;
            if (endDate && transferDate > endDate) return false;
            return true;
          });
        }

        // Group transfers by day
        const transfersByDay = {};
        filteredTransfers.forEach((transfer) => {
          if (transfer.timestamp) {
            const date = dayjs(transfer.timestamp).format("YYYY-MM-DD");
            if (!transfersByDay[date]) {
              transfersByDay[date] = {
                date,
                count: 0,
                successful: 0,
                transferring: 0,
                error: 0,
              };
            }
            transfersByDay[date].count += 1;

            // Determine transfer status
            if (transfer.status === "transferring") {
              transfersByDay[date].transferring += 1;
            } else if (transfer.success === true) {
              transfersByDay[date].successful += 1;
            } else if (transfer.success === false) {
              transfersByDay[date].error += 1;
            }
          }
        });

        // Convert to array and sort by date
        const dailyArray = Object.values(transfersByDay).sort((a, b) =>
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
              successful: 0,
              transferring: 0,
              error: 0,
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

    fetchTransfers();
  }, [
    filterCart,
    startDate,
    endDate,
    providedCarts,
    prefetchedTransfersByCartId,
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
      key: "successful",
      label: "Successful",
      color: "#2e7d32",
      icon: <SuccessIcon sx={{ fontSize: 18, mr: 0.5 }} />,
    },
    {
      key: "transferring",
      label: "Transferring",
      color: "#ed6c02",
      icon: <TransferringIcon sx={{ fontSize: 18, mr: 0.5 }} />,
    },
    {
      key: "error",
      label: "Error",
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
    return <Alert severity="error">Error loading transfer data: {error}</Alert>;
  }

  return (
    <Paper sx={{ p: 3 }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Daily Transfers Overview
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
          No transfer data available for the selected period.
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
                {visibleSeries.successful && (
                  <Line
                    type="monotone"
                    dataKey="successful"
                    stroke={seriesConfig[0].color}
                    strokeWidth={2}
                    name="successful"
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                )}
                {visibleSeries.transferring && (
                  <Line
                    type="monotone"
                    dataKey="transferring"
                    stroke={seriesConfig[1].color}
                    strokeWidth={2}
                    name="transferring"
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                )}
                {visibleSeries.error && (
                  <Line
                    type="monotone"
                    dataKey="error"
                    stroke={seriesConfig[2].color}
                    strokeWidth={2}
                    name="error"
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
                {visibleSeries.successful && (
                  <Bar
                    dataKey="successful"
                    fill={seriesConfig[0].color}
                    name="successful"
                    stackId="1"
                  />
                )}
                {visibleSeries.transferring && (
                  <Bar
                    dataKey="transferring"
                    fill={seriesConfig[1].color}
                    name="transferring"
                    stackId="1"
                  />
                )}
                {visibleSeries.error && (
                  <Bar
                    dataKey="error"
                    fill={seriesConfig[2].color}
                    name="error"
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
                {visibleSeries.successful && (
                  <Bar
                    dataKey="successful"
                    fill={seriesConfig[0].color}
                    name="successful"
                  />
                )}
                {visibleSeries.transferring && (
                  <Bar
                    dataKey="transferring"
                    fill={seriesConfig[1].color}
                    name="transferring"
                  />
                )}
                {visibleSeries.error && (
                  <Bar
                    dataKey="error"
                    fill={seriesConfig[2].color}
                    name="error"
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

export default DailyTransfersChart;
