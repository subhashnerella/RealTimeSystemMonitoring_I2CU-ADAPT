# I2CU-ADAPT Monitoring Dashboard

A React-based web dashboard for monitoring multiple I2CU-ADAPT Real-Time System carts. This dashboard provides real-time monitoring of all carts' status, patient information, file transfers, AI processing tasks, and system settings.

## Features

### Multi-Cart Support

- **All Carts Overview**: View all carts in a grid with key status indicators
- **Cart Details**: Drill down into individual cart details with full monitoring capabilities
- **MongoDB Integration**: Automatically discovers and displays all carts from MongoDB

### Monitoring Features

- **Dashboard Overview**: Real-time summary of system status, patient info, recording status, and task counts
- **System Status**: Detailed view of camera connections, recording status, Thunderboard sensor data, and folder cleanup operations
- **Patient Information**: Current patient details and patient history
- **File Transfer History**: Complete history of file transfers to shared drives with success/failure status
- **Tasks**: AI processing task status, progress, and results
- **Settings**: View system and AI processing configuration

## Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Monitoring Backend running on `http://localhost:8001` (see `monitor_backend/README.md`)
- MongoDB with `system_monitoring` collection containing cart data

## Installation

1. Navigate to the `monitor_frontend` directory:

   ```bash
   cd monitor_frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

## Running the Application

### Development Mode

Start the development server:

```bash
npm run dev
```

The application will be available at `http://localhost:5174`

### Production Build

Build for production:

```bash
npm run build
```

The built files will be in the `dist` directory.

Preview the production build:

```bash
npm run preview
```

## API Endpoints Used

The monitoring dashboard uses the **Monitoring Backend** (`monitor_backend`) for all multi-cart operations:

### Multi-Cart Endpoints (Monitoring Backend - Port 8001)

- `GET /api/carts` - Get list of all carts from MongoDB
- `GET /api/cart/{cart_id}` - Get comprehensive status for a specific cart
- `GET /api/cart/{cart_id}/status` - Get only status information
- `GET /api/cart/{cart_id}/patient` - Get patient information
- `GET /api/cart/{cart_id}/transfers` - Get file transfer history
- `GET /api/cart/{cart_id}/tasks` - Get AI processing tasks
- `GET /api/health` - Health check endpoint

**Note**: The monitoring backend is a separate service that only reads from MongoDB. Make sure it's running before using the dashboard.

### Configuration

The frontend finds the API through `VITE_API_URL`:

- `.env.production`: `/api`. In production the backend serves this frontend, so the API is on the same server.
- `.env.development`: `http://localhost:8001/api`, the backend running on its own for `npm run dev`.

## Data Sources

The dashboard can display data from two sources:

### MongoDB (Multi-Cart Mode)

When MongoDB is enabled, the dashboard fetches data from MongoDB for all carts:

- Cart list and overview from `system_monitoring` collection
- Individual cart data including status, patient info, transfers, and tasks

### Local Files (Single Cart Mode)

For the local cart, data is read from JSON files in `backend/logs/`:

- `current_patient.json` - Current patient information
- `file_transfers.json` - File transfer history
- `status.json` - System status
- `tasks.json` - AI processing tasks

**Note**: To use multi-cart monitoring, MongoDB must be enabled in `backend/settings.json` and carts must be uploading their data to MongoDB.

## Features

### Auto-Refresh

- Dashboard: Refreshes every 5 seconds
- System Status: Refreshes every 5 seconds
- Patient Info: Refreshes every 10 seconds
- File Transfers: Refreshes every 10 seconds
- Tasks: Refreshes every 5 seconds
- Settings: Refreshes every 30 seconds

### Connection Status

The dashboard displays a connection indicator in the top bar showing whether the backend API is accessible. The indicator checks connectivity every 30 seconds.

## Project Structure

```
monitor_frontend/
├── src/
│   ├── components/
│   │   ├── Dashboard.jsx          # Main dashboard overview
│   │   ├── SystemStatus.jsx        # Detailed system status
│   │   ├── PatientInfo.jsx         # Patient information
│   │   ├── FileTransferHistory.jsx # File transfer history
│   │   ├── Tasks.jsx               # AI processing tasks
│   │   └── Settings.jsx            # System settings
│   ├── services/
│   │   └── api.js                  # API service layer
│   ├── App.jsx                     # Main app component with routing
│   ├── main.jsx                    # React entry point
│   └── index.css                   # Global styles
├── index.html                      # HTML template
├── package.json                    # Dependencies
├── vite.config.js                  # Vite configuration
└── README.md                       # This file
```

## Technologies Used

- **React 18** - UI framework
- **Material-UI (MUI)** - Component library
- **React Router** - Routing
- **Axios** - HTTP client
- **Day.js** - Date formatting
- **Vite** - Build tool

## Troubleshooting

### Cannot connect to monitoring backend

- Ensure the monitoring backend service is running on `http://localhost:8001`
- Check the monitoring backend logs for MongoDB connection errors
- Verify the API is accessible by visiting `http://localhost:8001/health` in a browser
- Check Windows Firewall settings
- Verify MongoDB connection string in monitoring backend configuration

### No carts showing in "All Carts" view

- Ensure MongoDB is enabled in `backend/settings.json`
- Verify MongoDB connection string is correct
- Check that carts are uploading their data to MongoDB
- Look for MongoDB connection errors in backend logs
- Ensure the `icu_cart_id` is set correctly in each cart's `settings.json`

### Data not updating

- Check browser console for errors
- Verify the backend API is responding correctly
- Check network tab in browser dev tools for failed requests
- For MongoDB data, verify the connection is working

### Port already in use

If port 5174 is already in use, you can change it in `vite.config.js`:

```javascript
server: {
  port: 5401, // Change to available port
}
```

## License

MIT
