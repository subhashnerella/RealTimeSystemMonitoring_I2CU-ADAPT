import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Grid,
  Card,
  CardContent,
  Typography,
  Box,
  CircularProgress,
  Alert,
  Chip,
  Button,
} from "@mui/material";
import {
  LocalHospital as CartIcon,
  Person as PersonIcon,
  Videocam as RecordingIcon,
  Storage as TransferIcon,
  CheckCircle as SuccessIcon,
  Error as ErrorIcon,
  Task as TaskIcon,
  Sensors as ThunderboardIcon,
} from "@mui/icons-material";
import dayjs from "dayjs";
import { monitoringAPI } from "../services/api";

function CartOverview({ onSelectCart }) {
  const [carts, setCarts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();
  const isInitialLoad = useRef(true);

  useEffect(() => {
    const fetchCarts = async () => {
      try {
        // Only show loading on initial fetch
        if (isInitialLoad.current) {
          setLoading(true);
        }
        const data = await monitoringAPI.getAllCarts();
        setCarts(data.carts || []);
        setError(null);
      } catch (err) {
        // Check if it"s a connection or not found error
        if (err.response?.status === 404 || err.code === "ERR_NETWORK") {
          setError(null);
          setCarts([]);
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

    fetchCarts();
  }, []);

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
    return (
      <Alert severity="error">
        Error loading carts: {error}
        <br />
        <Typography variant="body2" sx={{ mt: 1 }}>
          Please check that the monitoring backend is running and MongoDB is
          accessible.
        </Typography>
      </Alert>
    );
  }

  if (carts.length === 0) {
    return (
      <Box>
        <Typography variant="h4" gutterBottom>
          All Carts Overview
        </Typography>
        <Alert severity="info">
          No carts found in the system yet. Carts will appear here once they
          start sending monitoring data to MongoDB.
        </Alert>
      </Box>
    );
  }

  return (
    <Box>
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mb: 3,
        }}
      >
        <Typography variant="h4">All Carts Overview</Typography>
        <Typography variant="body2" color="textSecondary">
          Total: {carts.length} cart(s)
        </Typography>
      </Box>

      <Grid container spacing={3}>
        {carts.map((cart) => (
          <Grid item xs={12} sm={6} md={4} key={cart.cart_id}>
            <Card
              sx={{
                height: "100%",
                display: "flex",
                flexDirection: "column",
                cursor: "pointer",
                transition: "transform 0.2s, box-shadow 0.2s",
                "&:hover": {
                  transform: "translateY(-4px)",
                  boxShadow: 4,
                },
              }}
              onClick={() => {
                if (onSelectCart) {
                  onSelectCart(cart.cart_id);
                }
                navigate(`/cart/${cart.cart_id}`);
              }}
            >
              <CardContent>
                <Box sx={{ display: "flex", alignItems: "center", mb: 2 }}>
                  <CartIcon
                    sx={{ fontSize: 40, mr: 1, color: "primary.main" }}
                  />
                  <Typography variant="h5">{cart.cart_id}</Typography>
                </Box>

                <Box sx={{ mb: 2 }}>
                  <Box sx={{ display: "flex", alignItems: "center", mb: 1 }}>
                    <RecordingIcon
                      sx={{ fontSize: 20, mr: 1, color: "text.secondary" }}
                    />
                    <Typography variant="body2" color="textSecondary">
                      Depth Camera
                    </Typography>
                    <Chip
                      label={
                        cart.depth_camera_connected
                          ? "Connected"
                          : "Disconnected"
                      }
                      color={cart.depth_camera_connected ? "success" : "error"}
                      size="small"
                      sx={{ ml: "auto" }}
                    />
                  </Box>

                  <Box sx={{ display: "flex", alignItems: "center", mb: 1 }}>
                    <RecordingIcon
                      sx={{ fontSize: 20, mr: 1, color: "text.secondary" }}
                    />
                    <Typography variant="body2" color="textSecondary">
                      RGB Camera
                    </Typography>
                    <Chip
                      label={
                        cart.rgb_camera_connected ? "Connected" : "Disconnected"
                      }
                      color={cart.rgb_camera_connected ? "success" : "error"}
                      size="small"
                      sx={{ ml: "auto" }}
                    />
                  </Box>
                  <Box sx={{ display: "flex", alignItems: "center", mb: 1 }}>
                    <ThunderboardIcon
                      sx={{ fontSize: 20, mr: 1, color: "text.secondary" }}
                    />
                    <Typography variant="body2" color="textSecondary">
                      Thunderboard
                    </Typography>
                    <Chip
                      label={
                        cart.thunderboard_connected
                          ? "Connected"
                          : "Disconnected"
                      }
                      color={cart.thunderboard_connected ? "success" : "error"}
                      size="small"
                      sx={{ ml: "auto" }}
                    />
                  </Box>

                  <Box sx={{ display: "flex", alignItems: "center", mb: 1 }}>
                    <RecordingIcon
                      sx={{ fontSize: 20, mr: 1, color: "text.secondary" }}
                    />
                    <Typography variant="body2" color="textSecondary">
                      Recording
                    </Typography>
                    <Chip
                      label={cart.recording_active ? "Active" : "Inactive"}
                      color={cart.recording_active ? "success" : "error"}
                      size="small"
                      sx={{ ml: "auto" }}
                    />
                  </Box>

                  <Box sx={{ display: "flex", alignItems: "center", mb: 1 }}>
                    <PersonIcon
                      sx={{ fontSize: 20, mr: 1, color: "text.secondary" }}
                    />
                    <Typography variant="body2" color="textSecondary">
                      Patient
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ ml: "auto", fontWeight: "bold" }}
                    >
                      {cart.current_patient || "None"}
                    </Typography>
                  </Box>

                  <Box sx={{ display: "flex", alignItems: "center", mb: 1 }}>
                    <TransferIcon
                      sx={{ fontSize: 20, mr: 1, color: "text.secondary" }}
                    />
                    <Typography variant="body2" color="textSecondary">
                      Transfers
                    </Typography>
                    <Box sx={{ ml: "auto", display: "flex", gap: 1 }}>
                      {cart.successful_transfers !== undefined && (
                        <Chip
                          icon={<SuccessIcon />}
                          label={cart.successful_transfers}
                          color="success"
                          size="small"
                        />
                      )}
                    </Box>
                  </Box>

                  <Box sx={{ display: "flex", alignItems: "center", mb: 1 }}>
                    <TaskIcon
                      sx={{ fontSize: 20, mr: 1, color: "text.secondary" }}
                    />
                    <Typography variant="body2" color="textSecondary">
                      Tasks
                    </Typography>
                    <Box sx={{ ml: "auto", display: "flex", gap: 1 }}>
                      {cart.completed_tasks !== undefined && (
                        <Chip
                          icon={<SuccessIcon />}
                          label={cart.completed_tasks}
                          color="success"
                          size="small"
                        />
                      )}
                    </Box>
                  </Box>
                </Box>

                {cart.last_updated && (
                  <Typography variant="caption" color="textSecondary">
                    Last updated:{" "}
                    {dayjs(cart.last_updated).format("MM/DD/YYYY HH:mm:ss")}
                  </Typography>
                )}

                <Button
                  variant="outlined"
                  fullWidth
                  sx={{ mt: 2 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onSelectCart) {
                      onSelectCart(cart.cart_id);
                    }
                    navigate(`/cart/${cart.cart_id}`);
                  }}
                >
                  View Details
                </Button>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}

export default CartOverview;
