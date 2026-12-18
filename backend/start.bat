@echo off
REM Start Monitoring Backend Service
echo Starting I2CU-ADAPT Monitoring Backend...
echo.

REM Check if Python is available
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python is not installed or not in PATH
    pause
    exit /b 1
)

REM Install dependencies if needed
if not exist "venv\" (
    echo Creating virtual environment...
    python -m venv venv
    echo Installing dependencies...
    call venv\Scripts\activate.bat
    pip install -r requirements.txt
) else (
    call venv\Scripts\activate.bat
)

REM Start the service
echo.
echo Starting service on port 8001...
echo Press Ctrl+C to stop
echo.
python main.py

pause

