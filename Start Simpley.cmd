@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1 || goto nodeMissing
where npm.cmd >nul 2>&1 || goto nodeMissing
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" || goto nodeMissing
where ffmpeg.exe >nul 2>&1 || goto ffMissing
where ffprobe.exe >nul 2>&1 || goto ffMissing
if exist node_modules\.simpley-installed goto launch
echo Installing dependencies for the first launch...
call npm.cmd ci --no-audit --no-fund
if errorlevel 1 goto failed
type nul >node_modules\.simpley-installed
:launch
set "PORT=5173"
set "CODEX_PREVIEW_HOST="
echo Keep this window open while using Simpley.
node launch-windows.mjs
if errorlevel 1 goto failed
exit /b 0
:nodeMissing
echo Install Node.js 22 or newer from https://nodejs.org/ then reopen this file.
goto failed
:ffMissing
echo Install FFmpeg with ffprobe on PATH. In a terminal run winget install --id Gyan.FFmpeg -e
echo Open this file again after installing.
:failed
pause
exit /b 1
