# I2CU-ADAPT Monitoring Backend

A read-only FastAPI service that provides monitoring data from MongoDB for multiple I2CU-ADAPT carts. This service only reads from the `system_monitoring` collection and does not perform any write operations.

## Features

- **Read-only**: Only reads from MongoDB, no write operations
- **Multi-cart support**: Aggregates data from all carts in MongoDB
- **RESTful API**: Clean REST endpoints for monitoring data
- **Health checks**: Built-in health check endpoint
- **CORS enabled**: Ready for frontend integration

## Prerequisites

- Python 3.8 or higher
- MongoDB server accessible (connection string required)
- MongoDB database with `system_monitoring` collection containing cart data

## Installation

1. Navigate to the `monitor_backend` directory:

   ```bash
   cd monitor_backend
   ```

2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

## Configuration

The service can be configured via environment variables or a config file.

### Environment Variables

- `MONGODB_CONNECTION_STRING` - MongoDB connection string (default: `mongodb://localhost:27017/`)
- `MONGODB_DATABASE` - Database name (default: `i2cu_recordings`)
- `MONGODB_MONITORING_COLLECTION` - Collection name (default: `system_monitoring`)
- `MONITOR_HOST` - API host (default: `0.0.0.0`)
- `MONITOR_PORT` - API port (default: `8001`)

### Config File (Optional)

Create a `config.json` file in the `monitor_backend` directory:

```json
{
  "mongodb": {
    "connection_string": "mongodb://server.example.org:27019/",
    "database_name": "i2cu_recordings",
    "monitoring_collection": "system_monitoring"
  },
  "api": {
    "host": "0.0.0.0",
    "port": 8001
  }
}
```

## Running the Service

### Development Mode

```bash
python main.py
```

Or using uvicorn directly:

```bash
uvicorn main:app --host 0.0.0.0 --port 8001 --reload
```

### Production Mode

```bash
uvicorn main:app --host 0.0.0.0 --port 8001 --workers 4
```

The service will start on `http://localhost:8001` by default.

## API Endpoints

Every API path starts with `/api`. The same app also serves the dashboard at `/`
(see the root README), and the dashboard's pages use addresses such as `/carts`.

### Health Check

- `GET /api` - Root endpoint with API information
- `GET /api/health` - Health check endpoint (checks MongoDB connection)

### Cart Monitoring

- `GET /api/carts` - Get list of all carts with summary information
- `GET /api/cart/{cart_id}` - Get comprehensive status for a specific cart
- `GET /api/cart/{cart_id}/status` - Get only status information for a cart
- `GET /api/cart/{cart_id}/patient` - Get patient information for a cart
- `GET /api/cart/{cart_id}/transfers` - Get file transfer history for a cart
- `GET /api/cart/{cart_id}/tasks` - Get AI processing tasks for a cart

The full list, including the RabbitMQ command and preview endpoints under `/api/devices/`,
is in the API documentation below.

## API Documentation

Once the service is running, you can access:

- **Swagger UI**: `http://localhost:8001/api/docs`
- **ReDoc**: `http://localhost:8001/api/redoc`

On the BME server: `http://server.example.org:5401/api/docs`. Sign in on the dashboard first:
the documentation, like every API address except `/api/health` and `/api/auth/login`, needs a
signed-in session.

## MongoDB Data Structure

The service expects data in the `system_monitoring` collection with the following structure:

```json
{
  "type": "status" | "current_patient" | "file_transfers" | "tasks",
  "icu_cart_id": "CART6",
  "data": { ... },
  "timestamp": "2025-12-08T16:34:37.494233",
  "source": "status.json"
}
```

## Example Usage

### Get all carts

```bash
curl http://localhost:8001/api/carts
```

### Get specific cart status

```bash
curl http://localhost:8001/api/cart/CART6
```

### Get cart patient info

```bash
curl http://localhost:8001/api/cart/CART6/patient
```

## Error Handling

The API returns appropriate HTTP status codes:

- `200` - Success
- `404` - Cart or resource not found
- `500` - Internal server error
- `503` - Service unavailable (MongoDB connection failed)

## Architecture

```
monitor_backend/
├── main.py              # FastAPI application entry point
├── config.py            # Configuration management
├── requirements.txt     # Python dependencies
├── routes/
│   └── monitoring.py    # Monitoring API routes
└── utils/
    └── mongodb.py       # MongoDB connection utilities
```

## Security Notes

- Every API address needs a signed-in user (accounts in `DASHBOARD_USERS`, see the root README),
  except `/api/health` and `/api/auth/login`. Sign-ins are rate-limited per address.
- No CORS: the API is only called by the dashboard served from the same address. Requests that
  change something are refused when the browser reports another site as their origin.
- The commands under `/api/devices/` control the carts (recording, cameras), so they are not read-only.
- Patient information from carts that encrypt it is decrypted with `PATIENT_DATA_KEY`; passwords
  and keys in cart settings are never returned.
- Serve the dashboard over HTTPS (`SSL_CERTFILE`, `SSL_KEYFILE`) so passwords and patient data
  do not cross the network readable.

## Troubleshooting

### MongoDB Connection Failed

- Verify MongoDB connection string is correct
- Check network connectivity to MongoDB server
- Ensure MongoDB server is running
- Check firewall settings

### No Carts Found

- Verify carts are uploading data to MongoDB
- Check that `icu_cart_id` field is set in documents
- Verify collection name matches configuration

### Port Already in Use

Change the port using environment variable:

```bash
MONITOR_PORT=8002 python main.py
```

## License

MIT
