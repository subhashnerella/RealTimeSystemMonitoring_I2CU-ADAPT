import React, { useState, useEffect } from "react";
import {
  Box,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  CircularProgress,
  Alert,
} from "@mui/material";
import { monitoringAPI } from "../services/api";

function CartSelector({ selectedCart, onSelectCart }) {
  const [carts, setCarts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchCarts = async () => {
      try {
        setLoading(true);
        const response = await monitoringAPI.getAllCarts();
        setCarts(response.carts || []);

        // Auto-select first cart if none selected
        if (!selectedCart && response.carts && response.carts.length > 0) {
          onSelectCart(response.carts[0].cart_id);
        }
        setError(null);
      } catch (err) {
        // Check if it's a 404 or connection error
        if (err.response?.status === 404 || err.code === "ERR_NETWORK") {
          setError(null);
          setCarts([]);
        } else {
          setError(err.message);
        }
      } finally {
        setLoading(false);
      }
    };

    fetchCarts();
  }, []);

  if (loading) {
    return (
      <Box display="flex" alignItems="center" gap={2}>
        <CircularProgress size={20} />
        <span>Loading carts...</span>
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        Error loading carts: {error}
      </Alert>
    );
  }

  if (carts.length === 0) {
    return (
      <Alert severity="warning" sx={{ mb: 2 }}>
        No carts found in the system
      </Alert>
    );
  }

  return (
    <FormControl fullWidth sx={{ mb: 3, maxWidth: 300 }}>
      <InputLabel id="cart-select-label">Select Cart</InputLabel>
      <Select
        labelId="cart-select-label"
        id="cart-select"
        value={selectedCart || ""}
        label="Select Cart"
        onChange={(e) => onSelectCart(e.target.value)}
      >
        {carts.map((cart) => (
          <MenuItem key={cart.cart_id} value={cart.cart_id}>
            {cart.cart_id}
            {cart.current_patient && ` - Patient: ${cart.current_patient}`}
            {cart.recording_active && " 🔴"}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}

export default CartSelector;
