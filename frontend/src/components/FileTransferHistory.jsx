import React, { useState, useEffect } from "react";
import {
  Paper,
  Typography,
  Box,
  CircularProgress,
  Alert,
  Chip,
  Grid,
  Card,
  CardContent,
  LinearProgress,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from "@mui/material";
import {
  CheckCircle as SuccessIcon,
  Error as ErrorIcon,
  ExpandMore as ExpandMoreIcon,
  Storage as StorageIcon,
  Pending as PendingIcon,
  Timer as TimerIcon,
} from "@mui/icons-material";
import dayjs from "dayjs";
import { monitoringAPI } from "../services/api";
import CartSelector from "./CartSelector";
import { DataGrid } from "@mui/x-data-grid";
import { StatCard } from "./common/StatCard";

function FileTransferHistory({
  data: propData,
  selectedCart,
  setSelectedCart,
}) {
  const [data, setData] = useState(propData || null);
  const [loading, setLoading] = useState(!propData);
  const [error, setError] = useState(null);
  const [currentTime, setCurrentTime] = useState(Date.now());

  useEffect(() => {
    // If data is provided as prop, use it and don't fetch
    if (propData) {
      setData(propData);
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
        const transferData = await monitoringAPI.getCartTransfers(selectedCart);
        setData(transferData || {});
        setError(null);
      } catch (err) {
        // Check if it's a 404 (not found) error
        if (err.response?.status === 404) {
          setError(null);
          setData({});
        } else {
          setError(err.message);
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [propData, selectedCart]);

  // Update current time every second for transfers in progress
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const getAverageTransferTime = (transferList) => {
    const transferLength = 10;
    const totalTransferTime = transferList
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
      .slice(0, transferLength)
      .reduce((acc, transfer) => {
        return acc + (transfer.transfer_time_seconds || 0);
      }, 0);
    return (totalTransferTime / transferLength).toFixed(2);
  };

  if (loading && !data) {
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
      <Alert severity="error">Error loading transfer history: {error}</Alert>
    );
  }

  const history = data?.history || [];

  // Define DataGrid columns
  const columns = [
    {
      field: "timestamp",
      headerName: "Timestamp",
      align: "center",
      headerAlign: "center",
      flex: 1,
      valueFormatter: (params) =>
        params ? dayjs(params).format("YYYY-MM-DD HH:mm:ss") : "N/A",
    },
    {
      field: "status",
      headerName: "Status",
      align: "center",
      headerAlign: "center",
      flex: 1,
      valueFormatter: (params) => (params ? params : "N/A"),
      renderCell: (params) => {
        // Check if transfer is in progress (no transfer_time_seconds and no success/error status)
        const isTransferring = params.row.status === "transferring";

        if (isTransferring) {
          return <Chip label="Transferring" color="warning" size="small" />;
        }

        return (
          <Chip
            icon={params.row.success ? <SuccessIcon /> : <ErrorIcon />}
            label={params.row.success ? "Success" : "Error"}
            color={params.row.success ? "success" : "error"}
            size="small"
          />
        );
      },
    },
    {
      field: "files_copied",
      headerName: "Files Copied",
      align: "center",
      headerAlign: "center",
      renderCell: (params) => {
        if (params.row.status === "transferring") {
          return <Chip label="Transferring" color="warning" size="small" />;
        }
        return <Chip label={params.value} color="success" size="small" />;
      },
    },
    {
      field: "transferred_files",
      headerName: "Transferred Files",
      flex: 2,
      align: "center",
      headerAlign: "center",
      renderCell: (params) => {
        if (params.row.status === "transferring") {
          return <Chip label="Transferring" color="warning" size="small" />;
        }
        return <>
          {params.value ? (
            params.value.map((file) => (
              <Chip sx={{
                marginY: 1,
                height: 'auto',
                '& .MuiChip-label': {
                  display: 'block',
                  whiteSpace: 'normal',
                },
              }} key={file} label={file} color="success" size="small" />
            ))
          ) : (
            <Chip label="N/A" color="error" size="small" />
          )}
        </>;
      },
    },
    {
      field: "transferred_items",
      headerName: "Type",
      align: "center",
      headerAlign: "center",
      flex: 1,
      renderCell: (params) => {
        return params.value.map((item) => (
          <Chip
            label={item}
            size="small"
            sx={{
              backgroundColor:
                item === "RGB"
                  ? "primary.main"
                  : item === "Depth"
                    ? "secondary.main"
                    : item === "AccelerometerData"
                      ? "teal"
                      : item === "ProcessedOutputs"
                        ? "#A53860"
                        : item === "EnvironmentData"
                          ? "green"
                          : "gray",
              margin: "2px",
              color: "white",
            }}
          />
        ));
      },
    },
    {
      field: "transfer_time_seconds",
      headerName: "Transfer Time",
      align: "center",
      headerAlign: "center",
      flex: 1.5,
      renderCell: (params) => {
        const row = params.row;

        // Check if transfer is in progress (no transfer_time_seconds yet)
        if (params.row.status === "transferring") {
          // Use currentTime state to trigger re-render every second
          const elapsedSeconds = dayjs(currentTime).diff(
            dayjs(row.timestamp),
            "second",
            true,
          );
          const averageTransferTime = getAverageTransferTime(history);
          return (
            <>
              <LinearProgress
                variant="determinate"
                value={
                  (elapsedSeconds / averageTransferTime) * 100 > 100
                    ? 99
                    : (elapsedSeconds / averageTransferTime) * 100
                }
                sx={{ mb: 0.5 }}
                color="warning"
              />
              <Chip
                sx={{
                  height: "auto",
                  "& .MuiChip-label": {
                    display: "block",
                    whiteSpace: "normal",
                  },
                }}
                label={
                  <>
                    {((elapsedSeconds / averageTransferTime) * 100 > 100
                      ? 99
                      : (elapsedSeconds / averageTransferTime) * 100
                    ).toFixed(2)}
                    % --- {elapsedSeconds.toFixed(2)}s (
                    {(elapsedSeconds / 60).toFixed(2)} min)
                    <br />
                    <>Avg Time: {averageTransferTime}s</>
                  </>
                }
                color="warning"
                size="small"
              />
            </>
          );
        }

        return params.value ? (
          <>
            <LinearProgress
              variant="determinate"
              value={100}
              sx={{ mb: 0.5 }}
              color="success"
            />
            <Chip
              label={`100% --- ${params.value.toFixed(2)}s (${(
                params.value / 60
              ).toFixed(2)} min)`}
              color="success"
              size="small"
            />
          </>
        ) : (
          <Chip label="N/A" color="error" size="small" />
        );
      },
    },
    {
      field: "connection_type",
      headerName: "Connection Type",
      align: "center",
      headerAlign: "center",
      flex: 1,
      renderCell: (params) => {
        return params.value === "ethernet" ? (
          <Chip label={params.value} color="primary" size="small" />
        ) : params.value === "wifi" ? (
          <Chip label={params.value} color="secondary" size="small" />
        ) : (
          <Chip label="N/A" color="error" size="small" />
        );
      },
    },
    {
      field: "details",
      headerName: "Details",
      align: "center",
      headerAlign: "center",
      flex: 2,
      sortable: false,
      renderCell: (params) => (
        <Accordion
          sx={{
            boxShadow: "none",
            "&:before": { display: "none" },
            width: "100%",
          }}
        >
          <AccordionSummary
            expandIcon={<ExpandMoreIcon />}
            sx={{
              minHeight: "auto",
              "& .MuiAccordionSummary-content": {
                margin: "8px 0",
              },
            }}
          >
            <Typography variant="body2">View Details</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                gap: 1,
              }}
            >
              {params.row.message && (
                <Box>
                  <Typography variant="caption" color="textSecondary">
                    Message:
                  </Typography>
                  <Typography variant="body2">{params.row.message}</Typography>
                </Box>
              )}
              {params.row.transferred_path && (
                <Box>
                  <Typography variant="caption" color="textSecondary">
                    Transferred Path:
                  </Typography>
                  <Typography variant="body2" sx={{ wordBreak: "break-all" }}>
                    {params.row.transferred_path}
                  </Typography>
                </Box>
              )}
              {params.row.transferred_items &&
                params.row.transferred_items.length > 0 && (
                  <Box>
                    <Typography variant="caption" color="textSecondary">
                      Transferred Items ({params.row.transferred_items.length}):
                    </Typography>
                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "center",
                        gap: 1,
                        flexWrap: "wrap",
                        mt: 0.5,
                      }}
                    >
                      {params.row.transferred_items.map((item, idx) => (
                        <Chip
                          key={idx}
                          label={item}
                          size="small"
                          sx={{
                            backgroundColor:
                              item === "RGB"
                                ? "primary.main"
                                : item === "Depth"
                                  ? "secondary.main"
                                  : item === "AccelerometerData"
                                    ? "teal"
                                    : item === "ProcessedOutputs"
                                      ? "#A53860"
                                      : item === "EnvironmentData"
                                        ? "green"
                                        : "gray",
                            color: "white",
                          }}
                        />
                      ))}
                    </Box>
                  </Box>
                )}

              {params.row.transferred_files && params.row.transferred_files.length > 0 && (
                <Box>
                  <Typography variant="caption" color="textSecondary">
                    Transferred Files:
                  </Typography>
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "center",
                      gap: 1,
                      flexWrap: "wrap",
                      mt: 0.5,
                    }}
                  >
                    {params.row.transferred_files.map((file, idx) => (
                      <Typography variant="body2" sx={{ wordBreak: "break-all" }}>
                        {file}
                      </Typography>
                    ))}
                  </Box>
                </Box>
              )}
              {params.row.transfer_mode && (
                <Box>
                  <Typography variant="caption" color="textSecondary">
                    Transfer Mode:
                  </Typography>
                  <Typography variant="body2">
                    <Chip label={params.row.transfer_mode} size="small" />
                  </Typography>
                </Box>
              )}
              {params.row.timestamp && (
                <Typography variant="caption" color="textSecondary">
                  Timestamp:{" "}
                  {dayjs(params.row.timestamp).format("YYYY-MM-DD HH:mm:ss")}
                </Typography>
              )}
            </Box>
          </AccordionDetails>
        </Accordion>
      ),
    },
  ];

  // Prepare rows for DataGrid
  const rows = history
    .sort((a, b) => {
      // Sort by created_at descending (newest first)
      const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return timeB - timeA;
    })
    .map((transfer, index) => ({
      ...transfer,
      // Use transfer.id if available, otherwise create a unique ID
      id: `transfer-${index}-${transfer.timestamp}`,
    }));

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        File Transfer History
      </Typography>

      {!propData && (
        <CartSelector
          selectedCart={selectedCart}
          onSelectCart={setSelectedCart}
        />
      )}

      {!selectedCart && !propData ? (
        <Alert severity="info">
          Please select a cart to view file transfer history
        </Alert>
      ) : (
        <>
          {/* Summary Cards */}
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <StatCard
              title="Total Transfers"
              value={data?.total_transfers || 0}
              icon={<StorageIcon />}
              color="info"
              size="small"
            />
            <StatCard
              title="Successed"
              value={data?.successful_transfers || 0}
              icon={<SuccessIcon />}
              color="success"
              size="small"
            />
            <StatCard
              title="Transferring"
              value={data?.transferring_transfers || 0}
              icon={<PendingIcon />}
              color="warning"
              size="small"
            />
            <StatCard
              title="Error"
              value={data?.failed_transfers || 0}
              icon={<ErrorIcon />}
              color="error"
              size="small"
            />
            <StatCard
              title="Last Updated"
              value={
                data?.last_updated
                  ? dayjs(data.last_updated).format("MM/DD/YYYY HH:mm")
                  : "N/A"
              }
              icon={<TimerIcon />}
              color="#009688"
              size="small"
            />
          </Grid>

          {/* Transfer History Table */}
          {history.length > 0 ? (
            <Paper sx={{ width: "100%", height: 800 }}>
              <DataGrid
                rows={rows}
                columns={columns}
                initialState={{
                  pagination: {
                    paginationModel: { pageSize: 10 },
                  },
                }}
                pageSizeOptions={[5, 10, 25, 50, 100]}
                disableRowSelectionOnClick
                getRowHeight={() => "auto"}
                sx={{
                  "& .MuiDataGrid-cell": {
                    py: 1,
                  },
                }}
              />
            </Paper>
          ) : (
            <Card>
              <CardContent>
                <Typography variant="body1" color="textSecondary">
                  No transfer history available
                </Typography>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </Box>
  );
}

export default FileTransferHistory;
