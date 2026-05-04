@echo off
title ERP Dashboard - Update Data Only
cd /d "%~dp0"
color 0B

echo.
echo ================================================
echo    ERP Dashboard - Update Excel Data Only
echo ================================================
echo.

where python >nul 2>nul
if %errorlevel%==0 (
    python generate-packed-json.py
    goto :done
)

where py >nul 2>nul
if %errorlevel%==0 (
    py generate-packed-json.py
    goto :done
)

echo [ERROR] Python not found
echo Install Python and check "Add Python to PATH"
pause
exit /b 1

:done
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Update data failed. Please check Excel file names and sheet names.
    pause
    exit /b 1
)
echo.
echo [DONE] Data updated successfully.
pause
