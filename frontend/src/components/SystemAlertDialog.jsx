import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Alert,
  Box,
  CircularProgress,
} from "@mui/material";
import EmailIcon from "@mui/icons-material/Email";
import { monitoringAPI } from "../services/api";

function formatAxiosError(err) {
  const d = err.response?.data?.detail;
  if (Array.isArray(d)) {
    return d.map((e) => e.msg || JSON.stringify(e)).join("; ");
  }
  if (typeof d === "string") return d;
  return err.message || "Request failed";
}

/**
 * Modal to send POST /cart/{cartId}/alert (system alert email).
 */
function SystemAlertDialog({ open, onClose, cartId }) {
  const [errorTitle, setErrorTitle] = useState("");
  const [errorDetails, setErrorDetails] = useState("");
  const [actionHint, setActionHint] = useState("");
  const [recipientsText, setRecipientsText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
  }, [open]);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async () => {
    setFeedback(null);
    const title = errorTitle.trim();
    const details = errorDetails.trim();
    if (!title || !details) {
      setFeedback({
        severity: "warning",
        message: "Please enter both a title and details.",
      });
      return;
    }

    const body = {
      error_title: title,
      error_details: details,
    };
    const hint = actionHint.trim();
    if (hint) body.action_hint = hint;
    const recRaw = recipientsText.trim();
    if (recRaw) {
      body.recipients = recRaw
        .split(",")
        .map((r) => r.trim())
        .filter(Boolean);
    }

    setSubmitting(true);
    try {
      await monitoringAPI.sendSystemAlert(cartId, body);
      setFeedback({
        severity: "success",
        message: "Alert email was sent successfully.",
      });
      setErrorTitle("");
      setErrorDetails("");
      setActionHint("");
      setRecipientsText("");
    } catch (err) {
      setFeedback({
        severity: "error",
        message: formatAxiosError(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <EmailIcon color="primary" />
        Send system alert — {cartId}
      </DialogTitle>
      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          {feedback && (
            <Alert severity={feedback.severity}>{feedback.message}</Alert>
          )}
          <TextField
            label="Alert title"
            value={errorTitle}
            onChange={(e) => setErrorTitle(e.target.value)}
            fullWidth
            required
            disabled={submitting}
            placeholder="e.g. Depth pipeline stalled"
          />
          <TextField
            label="What happened"
            value={errorDetails}
            onChange={(e) => setErrorDetails(e.target.value)}
            fullWidth
            required
            multiline
            minRows={4}
            disabled={submitting}
            placeholder="Describe the issue for the email body…"
          />
          <TextField
            label="Requested action (optional)"
            value={actionHint}
            onChange={(e) => setActionHint(e.target.value)}
            fullWidth
            multiline
            minRows={2}
            disabled={submitting}
            placeholder="Leave empty to use the default hint"
          />
          <TextField
            label="Recipients (optional)"
            value={recipientsText}
            onChange={(e) => setRecipientsText(e.target.value)}
            fullWidth
            disabled={submitting}
            helperText="Comma-separated emails. If empty, the server uses ALERT_RECIPIENTS or its default."
          />
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} disabled={submitting}>
          Close
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={submitting}
          startIcon={
            submitting ? (
              <CircularProgress size={18} color="inherit" />
            ) : (
              <EmailIcon />
            )
          }
        >
          Send alert
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default SystemAlertDialog;
