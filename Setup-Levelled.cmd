@echo off
cd /d "%~dp0"
echo Levelled local development - fictional records only.
echo Python 3.12+ and an internet connection are required for initial dependency installation.
choice /C YN /M "Create local environment and install required Python packages"
if errorlevel 2 exit /b
py -3 -m venv .venv
if errorlevel 1 goto failed
.venv\Scripts\python.exe -m pip install -r platform-requirements.txt
if errorlevel 1 goto failed
echo.
echo Creating six fictional accounts in the local development database.
echo Keep the one-time invitation codes and medical MFA secret private.
.venv\Scripts\python.exe platform-server.py seed
if errorlevel 1 echo If you already ran setup, your database was not overwritten.
echo.
echo Double-click Run-Levelled.cmd to start the workspace. Keep this window open for the fictional invitations.
pause
exit /b
:failed
echo Setup failed. Verify Python is installed and packages can be downloaded.
pause
exit /b 1
