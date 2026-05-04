@echo off
title ERP Dashboard - Update Excel Data and Run Local Server
cd /d "%~dp0"
color 0A

echo.
echo ================================================
echo    ERP Dashboard - Local Test Server
echo    Step 1: Update packed JSON from Excel
echo    Step 2: Open Dashboard
echo ================================================
echo.

where python >nul 2>nul
if %errorlevel%==0 (
    set PYTHON_CMD=python
    goto :python_found
)

where py >nul 2>nul
if %errorlevel%==0 (
    set PYTHON_CMD=py
    goto :python_found
)

echo [ERROR] Python not found
echo Install Python and check "Add Python to PATH"
pause
exit /b 1

:python_found
echo [INFO] Updating data from Excel files in data\ ...
%PYTHON_CMD% generate-packed-json.py
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Update data failed. Please check Excel file names and sheet names.
    pause
    exit /b 1
)

echo.
echo [INFO] Data updated successfully.
echo.

for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4 Address"') do (
    set IP=%%a
    goto :found_ip
)
:found_ip
set IP=%IP: =%

echo ================================================
echo    On YOUR computer:
echo       http://localhost:8080
echo.
echo    From OTHER computers:
echo       http://%IP%:8080
echo ================================================
echo.
echo Test Logins:
echo   admin / admin123
echo   manager / mgr123
echo   finance / finance123
echo   sales / sales123
echo   store / store123
echo   viewer / viewer123
echo.
echo Press Ctrl+C to stop the server
echo ================================================
echo.

start http://localhost:8080
%PYTHON_CMD% -m http.server 8080 --bind 0.0.0.0
