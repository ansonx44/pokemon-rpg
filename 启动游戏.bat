@echo off
cd /d "%~dp0"
for %%F in ("release\win-unpacked\*RPG.exe") do (
  start "" "%%~fF"
  exit /b 0
)
for %%F in ("release\win-unpacked\*.exe") do (
  start "" "%%~fF"
  exit /b 0
)
call pnpm desktop
