import React, {
  useState,
  useEffect,
  useRef,
  lazy,
  Suspense,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  Grid,
  Paper,
  Typography,
  Box,
  CircularProgress,
  Alert,
  Chip,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from "@mui/material";
import {
  Storage as StorageIcon,
  Task as TaskIcon,
  Videocam as CameraIcon,
  CheckCircle as CheckIcon,
  Error as ErrorIcon,
  LocalHospital as CartIcon,
  ArrowForward as ArrowForwardIcon,
  Sensors as ThunderboardIcon,
} from "@mui/icons-material";
import dayjs from "dayjs";
import { monitoringAPI } from "../services/api";
import { StatCard } from "./common/StatCard";

const DailyTasksChart = lazy(() => import("./DailyTasksChart"));
const DailyTransfersChart = lazy(() => import("./DailyTransfersChart"));
const TaskProcessingTimeChart = lazy(() => import("./TaskProcessingTimeChart"));

const chartSuspenseFallback = (
  <Box
    display="flex"
    justifyContent="center"
    alignItems="center"
    minHeight={280}
  >
    <CircularProgress size={32} />
  </Box>
);

function Dashboard() {
  const [carts, setCarts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  /** null = prefetch in flight; object = done; undefined = no charts / idle */
  const [chartPrefetch, setChartPrefetch] = useState(undefined);
  const navigate = useNavigate();
  const isInitialLoad = useRef(true);
  const prefetchGeneration = useRef(0);

  useEffect(() => {
    const fetchAllCarts = async () => {
      try {
        if (isInitialLoad.current) {
          setLoading(true);
        }
        const data = await monitoringAPI.getAllCarts();
        const list = data.carts || [];
        if (list.length > 0) {
          setChartPrefetch(null);
        } else {
          setChartPrefetch(undefined);
        }
        setCarts(list);
        setError(null);

        if (isInitialLoad.current) {
          setLoading(false);
          isInitialLoad.current = false;
        }

        if (list.length > 0) {
          const gen = ++prefetchGeneration.current;
          try {
            const [taskResults, xferResults] = await Promise.all([
              Promise.all(
                list.map((c) =>
                  monitoringAPI.getCartTasks(c.cart_id).catch(() => ({})),
                ),
              ),
              Promise.all(
                list.map((c) =>
                  monitoringAPI.getCartTransfers(c.cart_id).catch(() => ({})),
                ),
              ),
            ]);
            if (gen !== prefetchGeneration.current) return;
            const tasksByCartId = {};
            const transfersByCartId = {};
            list.forEach((c, i) => {
              tasksByCartId[c.cart_id] = taskResults[i];
              transfersByCartId[c.cart_id] = xferResults[i];
            });
            setChartPrefetch({ tasksByCartId, transfersByCartId });
          } catch (prefErr) {
            console.error("Dashboard chart prefetch failed:", prefErr);
            if (gen === prefetchGeneration.current) {
              setChartPrefetch(undefined);
            }
          }
        }
      } catch (err) {
        if (err.response?.status === 404 || err.code === "ERR_NETWORK") {
          setError(null);
          setCarts([]);
          setChartPrefetch(undefined);
        } else {
          setError(err.message);
          setChartPrefetch(undefined);
        }
        if (isInitialLoad.current) {
          setLoading(false);
          isInitialLoad.current = false;
        }
      }
    };

    fetchAllCarts();
    return () => {
      prefetchGeneration.current += 1;
    };
  }, []);
  const aggregatedStats = carts.reduce(
    (acc, cart) => {
      acc.totalCarts = carts.length;
      acc.activeRecordings += cart.recording_active ? 1 : 0;
      acc.totalTransfers += cart.total_transfers || 0;
      acc.successfulTransfers += cart.successful_transfers || 0;
      acc.transferringTransfers += cart.transferring_transfers || 0;
      acc.totalTasks += cart.total_tasks || 0;
      acc.completedTasks += cart.completed_tasks || 0;
      acc.cartsWithPatients += cart.current_patient ? 1 : 0;
      return acc;
    },
    {
      totalCarts: 0,
      activeRecordings: 0,
      totalTransfers: 0,
      successfulTransfers: 0,
      transferringTransfers: 0,
      totalTasks: 0,
      completedTasks: 0,
      cartsWithPatients: 0,
    },
  );

  if (loading) {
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

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        All Carts Dashboard Summary
      </Typography>

      {carts.length === 0 ? (
        <Alert severity="info" sx={{ mt: 2 }}>
          No carts found in the system yet. Carts will appear here once they
          start sending monitoring data.
        </Alert>
      ) : (
        <>
          <Typography variant="body2" color="textSecondary" sx={{ mb: 3 }}>
            Last updated: {dayjs().format("YYYY-MM-DD HH:mm:ss")}
          </Typography>

          <Grid container spacing={3} sx={{ mb: 3 }}>
            {/* Total Carts */}
            <Grid item xs={12} sm={6} md={3}>
              <StatCard
                title="Total Carts"
                value={aggregatedStats.totalCarts}
                icon={<CartIcon />}
                color="primary"
              />
            </Grid>

            {/* Active Recordings */}
            <Grid item xs={12} sm={6} md={3}>
              <StatCard
                title="Active"
                value={aggregatedStats.activeRecordings}
                icon={<CameraIcon />}
                color={
                  aggregatedStats.activeRecordings > 0 ? "success" : "error"
                }
              />
            </Grid>

            {/* Total Transfers */}
            <Grid item xs={12} sm={6} md={3}>
              <StatCard
                title="Total Transfers"
                value={aggregatedStats.totalTransfers}
                icon={<StorageIcon />}
                color="info"
              />
            </Grid>

            {/* Total Tasks */}
            <Grid item xs={12} sm={6} md={3}>
              <StatCard
                title="Total Tasks"
                value={aggregatedStats.totalTasks}
                icon={<TaskIcon />}
                color="secondary"
              />
            </Grid>
          </Grid>


          {/* Carts Table */}
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              All Carts Details
            </Typography>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Cart ID</TableCell>
                    <TableCell>Depth Camera</TableCell>
                    <TableCell>RGB Camera</TableCell>
                    <TableCell>Thunderboard</TableCell>
                    <TableCell>Recording</TableCell>
                    <TableCell>Patient</TableCell>
                    <TableCell align="right">Transfers</TableCell>
                    <TableCell align="right">Tasks</TableCell>
                    <TableCell>Last Updated</TableCell>
                    <TableCell align="center">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {carts.map((cart) => (
                    <TableRow key={cart.cart_id} hover>
                      <TableCell>
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
                          <CartIcon color="primary" />
                          <Typography variant="body1" fontWeight="bold">
                            {cart.cart_id}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={
                            cart?.depth_camera_connected
                              ? "connected"
                              : "disconnected"
                          }
                          color={
                            cart?.depth_camera_connected ? "success" : "default"
                          }
                          size="small"
                          icon={<CameraIcon />}
                        />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={
                            cart?.rgb_camera_connected
                              ? "connected"
                              : "disconnected"
                          }
                          color={
                            cart?.rgb_camera_connected ? "success" : "default"
                          }
                          size="small"
                          icon={<CameraIcon />}
                        />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={
                            cart?.thunderboard_connected
                              ? "connected"
                              : "disconnected"
                          }
                          color={
                            cart?.thunderboard_connected ? "success" : "default"
                          }
                          size="small"
                          icon={<ThunderboardIcon />}
                        />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={cart.recording_active ? "Active" : "Inactive"}
                          color={cart.recording_active ? "success" : "default"}
                          size="small"
                          icon={
                            cart.recording_active ? (
                              <CheckIcon />
                            ) : (
                              <ErrorIcon />
                            )
                          }
                        />
                      </TableCell>
                      <TableCell>
                        {cart.current_patient ? (
                          <Typography variant="body2">
                            {cart.current_patient}
                          </Typography>
                        ) : (
                          <Typography variant="body2" color="textSecondary">
                            None
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <Box>
                          <Typography variant="body2">
                            Total: {cart.total_transfers || 0}
                          </Typography>
                          <Typography variant="caption" color="success.main">
                            Success: {cart.successful_transfers || 0}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell align="right">
                        <Box>
                          <Typography variant="body2">
                            Total: {cart.total_tasks || 0}
                          </Typography>
                          <Typography variant="caption" color="success.main">
                            Completed: {cart.completed_tasks || 0}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        {cart.last_updated ? (
                          <Typography variant="body2">
                            {dayjs(cart.last_updated).format(
                              "MM/DD/YYYY HH:mm",
                            )}
                          </Typography>
                        ) : (
                          <Typography variant="body2" color="textSecondary">
                            N/A
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="center">
                        <Button
                          variant="outlined"
                          size="small"
                          endIcon={<ArrowForwardIcon />}
                          onClick={() => navigate(`/cart/${cart.cart_id}`)}
                        >
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>

          {/* Daily Tasks Chart — lazy chunks + single parallel prefetch from parent */}
          <Grid container spacing={3} sx={{ my: 3 }}>
            <Grid item size={{ xs: 12, md: 6, lg: 6 }}>
              <Suspense fallback={chartSuspenseFallback}>
                <DailyTasksChart
                  providedCarts={carts}
                  prefetchedTasksByCartId={
                    chartPrefetch === null
                      ? null
                      : chartPrefetch?.tasksByCartId
                  }
                />
              </Suspense>
            </Grid>
            <Grid item size={{ xs: 12, md: 6, lg: 6 }}>
              <Suspense fallback={chartSuspenseFallback}>
                <DailyTransfersChart
                  providedCarts={carts}
                  prefetchedTransfersByCartId={
                    chartPrefetch === null
                      ? null
                      : chartPrefetch?.transfersByCartId
                  }
                />
              </Suspense>
            </Grid>
          </Grid>

          <Grid container spacing={3} sx={{ mb: 3 }}>
            <Grid item size={{ xs: 12 }}>
              <Suspense fallback={chartSuspenseFallback}>
                <TaskProcessingTimeChart
                  providedCarts={carts}
                  prefetchedTasksByCartId={
                    chartPrefetch === null
                      ? null
                      : chartPrefetch?.tasksByCartId
                  }
                />
              </Suspense>
            </Grid>
          </Grid>
        </>
      )}
    </Box>
  );
}

export default Dashboard;
