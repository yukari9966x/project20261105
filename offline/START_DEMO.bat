@echo off
rem Kats SuperApp - offline demo launcher (no internet, no install)
rem Uses Node.js if installed, otherwise Windows PowerShell.
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel%==0 (
  node "%~dp0tools\serve.mjs" "%~dp0site"
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1" -Root "%~dp0site"
)
echo.
echo The demo server has stopped. Press any key to close this window.
pause >nul
