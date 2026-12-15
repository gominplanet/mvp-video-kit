@echo off
rem MVP Video Kit installer for Windows: double-click this file.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" %*
set RESULT=%ERRORLEVEL%
if not defined MVP_NO_PAUSE (
  echo.
  pause
)
exit /b %RESULT%
