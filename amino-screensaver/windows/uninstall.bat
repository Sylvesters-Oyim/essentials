@echo off
setlocal
set "KEY=HKCU\Control Panel\Desktop"
rem Only clear the setting if it still points at this screensaver.
reg query "%KEY%" /v SCRNSAVE.EXE 2>nul | findstr /i "AMINOA" >nul && reg delete "%KEY%" /v SCRNSAVE.EXE /f >nul
if exist "%LOCALAPPDATA%\AminoAcids" rmdir /s /q "%LOCALAPPDATA%\AminoAcids"
echo Removed.
