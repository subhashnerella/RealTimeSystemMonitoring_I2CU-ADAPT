import React, { useState, useEffect } from "react";
import {
  Paper,
  Typography,
  Box,
  Grid,
  Card,
  CardContent,
  CircularProgress,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
} from "@mui/material";
import dayjs from "dayjs";
import { monitoringAPI } from "../services/api";
import CartSelector from "./CartSelector";

function PatientInfo({ data: propData, selectedCart, setSelectedCart }) {
  const [currentPatient, setCurrentPatient] = useState(
    propData?.current_patient || null,
  );
  const [patientHistory, setPatientHistory] = useState(
    propData?.patient_history || [],
  );
  const [loading, setLoading] = useState(!propData);
  const [error, setError] = useState(null);
  // Set when the cart's patient data is encrypted and the dashboard cannot decrypt it
  const [patientDataError, setPatientDataError] = useState(
    propData?._error || null,
  );

  useEffect(() => {
    // If data is provided as prop, use it and don't fetch
    if (propData) {
      setCurrentPatient(propData.current_patient || null);
      setPatientHistory(propData.patient_history || []);
      setPatientDataError(propData._error || null);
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
        const patientData = await monitoringAPI.getCartPatient(selectedCart);
        setCurrentPatient(patientData.current_patient || null);
        setPatientHistory(patientData.patient_history || []);
        setPatientDataError(patientData._error || null);
        setError(null);
      } catch (err) {
        // Check if it's a 404 (not found) error
        if (err.response?.status === 404) {
          setError(null);
          setCurrentPatient(null);
          setPatientHistory([]);
        } else {
          setError(err.message);
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [propData, selectedCart]);

  if (loading && !currentPatient) {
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
    return <Alert severity="error">Error loading patient info: {error}</Alert>;
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Patient Information
      </Typography>

      {!propData && (
        <CartSelector
          selectedCart={selectedCart}
          onSelectCart={setSelectedCart}
        />
      )}

      {!selectedCart && !propData ? (
        <Alert severity="info">
          Please select a cart to view patient information
        </Alert>
      ) : (
        <>
          {patientDataError && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              {patientDataError}
            </Alert>
          )}
          {/* Current Patient */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Current Patient
              </Typography>
              {currentPatient ? (
                <Grid container spacing={2} sx={{ mt: 1 }}>
                  <Grid item xs={12} sm={6} md={3}>
                    <Typography variant="body2" color="textSecondary">
                      Patient ID
                    </Typography>
                    <Typography variant="h6">
                      {currentPatient.patient_id || "N/A"}
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <Typography variant="body2" color="textSecondary">
                      Enrolled Time
                    </Typography>
                    <Typography variant="body1">
                      {currentPatient.enrolled_time
                        ? dayjs(currentPatient.enrolled_time).format(
                            "YYYY-MM-DD HH:mm",
                          )
                        : "N/A"}
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <Typography variant="body2" color="textSecondary">
                      Discharge Time
                    </Typography>
                    <Typography variant="body1">
                      {currentPatient.discharge_time
                        ? dayjs(currentPatient.discharge_time).format(
                            "YYYY-MM-DD HH:mm",
                          )
                        : "Not discharged"}
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <Typography variant="body2" color="textSecondary">
                      Status
                    </Typography>
                    <Chip
                      label={
                        currentPatient.discharge_time ? "Discharged" : "Active"
                      }
                      color={
                        currentPatient.discharge_time ? "default" : "success"
                      }
                      size="small"
                    />
                  </Grid>
                  {currentPatient.timestamp && (
                    <Grid item xs={12}>
                      <Typography variant="body2" color="textSecondary">
                        Last Updated:{" "}
                        {dayjs(currentPatient.timestamp).format(
                          "YYYY-MM-DD HH:mm:ss",
                        )}
                      </Typography>
                    </Grid>
                  )}
                </Grid>
              ) : (
                <Typography variant="body1" color="textSecondary">
                  No current patient
                </Typography>
              )}
            </CardContent>
          </Card>

          {/* Patient History */}
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Patient History
              </Typography>
              {patientHistory.length > 0 ? (
                <TableContainer
                  component={Paper}
                  variant="outlined"
                  sx={{ mt: 2 }}
                >
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>Patient ID</TableCell>
                        <TableCell>Enrolled Time</TableCell>
                        <TableCell>Discharge Time</TableCell>
                        <TableCell>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {patientHistory.map((patient, index) => (
                        <TableRow key={index}>
                          <TableCell>{patient.patient_id || "N/A"}</TableCell>
                          <TableCell>
                            {patient.enrolled_time
                              ? dayjs(patient.enrolled_time).format(
                                  "YYYY-MM-DD HH:mm",
                                )
                              : "N/A"}
                          </TableCell>
                          <TableCell>
                            {patient.discharge_time
                              ? dayjs(patient.discharge_time).format(
                                  "YYYY-MM-DD HH:mm",
                                )
                              : "Not discharged"}
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={
                                patient.discharge_time ? "Discharged" : "Active"
                              }
                              color={
                                patient.discharge_time ? "default" : "success"
                              }
                              size="small"
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Typography
                  variant="body1"
                  color="textSecondary"
                  sx={{ mt: 2 }}
                >
                  No patient history available
                </Typography>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </Box>
  );
}

export default PatientInfo;
