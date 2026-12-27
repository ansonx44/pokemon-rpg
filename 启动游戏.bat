@echo off
chcp 65001 >nul
cd /d E:\pokemonRPG
if exist "release\win-unpacked\宝可梦战斗爽14.5.exe" (
  start "" "release\win-unpacked\宝可梦战斗爽14.5.exe"
) else (
  call pnpm desktop
)
