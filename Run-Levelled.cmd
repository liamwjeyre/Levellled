@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Run Setup-Levelled.cmd first.
  pause
  exit /b 1
)
echo Levelled local development - fictional records only.
echo Open http://127.0.0.1:8000 in Edge or Chrome.
echo Close this window or press Ctrl+C to stop the server.
.venv\Scripts\python.exe platform-server.py serve
pause
