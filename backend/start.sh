#!/bin/bash
# Start Monitoring Backend Service

echo "Starting I2CU-ADAPT Monitoring Backend..."
echo ""

# Check if Python is available
if ! command -v python3 &> /dev/null; then
    echo "ERROR: Python 3 is not installed or not in PATH"
    exit 1
fi

# Create virtual environment if it doesn't exist
if [ ! -d "venv" ]; then
    echo "Creating virtual environment..."
    python3 -m venv venv
    echo "Installing dependencies..."
    source venv/bin/activate
    pip install -r requirements.txt
else
    source venv/bin/activate
fi

# Start the service
echo ""
echo "Starting service on port 8001..."
echo "Press Ctrl+C to stop"
echo ""
python main.py

