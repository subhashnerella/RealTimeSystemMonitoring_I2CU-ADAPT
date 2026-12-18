import React, { useState, useEffect } from "react";
import {
  Paper,
  Typography,
  Box,
  CircularProgress,
  Alert,
  Card,
  CardContent,
  Grid,
  Chip,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Divider,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { monitoringAPI } from "../services/api";

function Settings({ data: propData, selectedCart, setSelectedCart }) {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(!propData);
  const [error, setError] = useState(null);

  useEffect(() => {
    // If data is provided as prop, use it and don"t fetch
    if (propData) {
      setSettings(propData);
      setLoading(false);
      return;
    }

    // Don"t fetch if no cart is selected
    if (!selectedCart) {
      setLoading(false);
      return;
    }

    fetchSettings();
  }, [propData, selectedCart]);

  const fetchSettings = async () => {
    if (!selectedCart) return;

    try {
      setLoading(true);
      const settingsData = await monitoringAPI.getCartSettings(selectedCart);
      setSettings(settingsData || null);
      setError(null);
    } catch (err) {
      // Check if it"s a 404 (not found) error
      if (err.response?.status === 404) {
        setError(null);
        setSettings(null);
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading && !settings) {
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
    return <Alert severity="error">Error loading settings: {error}</Alert>;
  }

  // Helper function to check if a value should be displayed
  const shouldDisplayValue = (value, key) => {
    // Don"t display description objects
    if (key === "description") return false;
    return true;
  };

  // Helper function to render a setting value
  const renderValue = (value, isNested = false) => {
    if (value === null || value === undefined) {
      return (
        <Typography variant="body2" color="textSecondary">
          Not set
        </Typography>
      );
    } else if (typeof value === "boolean") {
      return (
        <Chip
          label={value ? "Enabled" : "Disabled"}
          color={value ? "success" : "default"}
          size="small"
        />
      );
    } else if (typeof value === "object") {
      // For nested objects, display as formatted JSON
      return (
        <Box
          component="pre"
          sx={{
            fontSize: "0.75rem",
            mt: 1,
            p: 1,
            bgcolor: "grey.100",
            borderRadius: 1,
            overflow: "auto",
            maxHeight: "200px",
          }}
        >
          {JSON.stringify(value, null, 2)}
        </Box>
      );
    } else {
      return <Typography variant="body1">{String(value)}</Typography>;
    }
  };

  // Helper function to format key names
  const formatKey = (key) => {
    return key.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
  };

  // Helper function to render a settings section
  const renderSection = (sectionName, sectionData) => {
    if (!sectionData || typeof sectionData !== "object") return null;

    // Filter out description field
    const entries = Object.entries(sectionData).filter(([key]) =>
      shouldDisplayValue(sectionData[key], key),
    );

    if (entries.length === 0) return null;

    return (
      <Accordion key={sectionName}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Typography variant="h6">{formatKey(sectionName)}</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Grid container spacing={2}>
            {entries.map(([key, value]) => {
              const description = sectionData.description?.[key];
              // Only show description if it"s a valid string
              const hasValidDescription =
                description &&
                typeof description === "string" &&
                description.trim().length > 0;

              return (
                <Grid item xs={12} sm={6} key={key}>
                  <Box>
                    <Typography
                      variant="body2"
                      color="textSecondary"
                      fontWeight="bold"
                    >
                      {formatKey(key)}
                    </Typography>
                    {renderValue(value, true)}
                    {hasValidDescription && (
                      <Typography
                        variant="caption"
                        color="textSecondary"
                        display="block"
                        sx={{ mt: 0.5, fontStyle: "italic" }}
                      >
                        {description}
                      </Typography>
                    )}
                  </Box>
                </Grid>
              );
            })}
          </Grid>
        </AccordionDetails>
      </Accordion>
    );
  };

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        System Settings
      </Typography>

      {!selectedCart && !propData ? (
        <Alert severity="info">Please select a cart to view settings</Alert>
      ) : !settings ? (
        <Alert severity="info">
          No settings available for this cart yet. Settings will appear once the
          cart configuration is uploaded.
        </Alert>
      ) : (
        <Box>
          {settings._mongodb_timestamp && (
            <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
              Last updated:{" "}
              {new Date(settings._mongodb_timestamp).toLocaleString()}
            </Typography>
          )}

          {/* Render all settings sections */}
          {Object.entries(settings)
            .filter(([key]) => !key.startsWith("_")) // Skip metadata fields
            .map(([sectionName, sectionData]) =>
              renderSection(sectionName, sectionData),
            )}

          {Object.keys(settings).filter((key) => !key.startsWith("_"))
            .length === 0 && (
            <Card>
              <CardContent>
                <Typography variant="body1" color="textSecondary">
                  No configuration settings available
                </Typography>
              </CardContent>
            </Card>
          )}
        </Box>
      )}
    </Box>
  );
}

export default Settings;
