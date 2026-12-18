import React, { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CssBaseline,
  TextField,
  Typography,
} from "@mui/material";
import LockIcon from "@mui/icons-material/Lock";
import { authAPI } from "../services/api";

// Sign-in page, shown until the dashboard has a valid session
function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const result = await authAPI.login(username.trim(), password);
      setPassword("");
      onLogin(result.username);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Could not reach the dashboard server. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        bgcolor: "background.default",
      }}
    >
      <CssBaseline />
      <Card sx={{ width: 360 }}>
        <CardContent>
          <Box
            component="form"
            onSubmit={handleSubmit}
            sx={{ display: "flex", flexDirection: "column", gap: 2 }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <LockIcon color="primary" />
              <Typography variant="h6">I2CU-ADAPT Monitoring</Typography>
            </Box>
            <Typography variant="body2" color="text.secondary">
              Sign in to see the carts.
            </Typography>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label="Name"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
              required
            />
            <TextField
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <Button
              type="submit"
              variant="contained"
              disabled={submitting || !username.trim() || !password}
            >
              {submitting ? "Signing in..." : "Sign in"}
            </Button>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}

export default Login;
