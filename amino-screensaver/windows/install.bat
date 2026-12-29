@echo off
rem Builds and installs the screensaver for the current user. No admin rights needed.
rem Usage: install.bat [idle minutes]     (default 5)
setlocal
set "MINUTES=%~1"
if "%MINUTES%"=="" set "MINUTES=5"
set /a SECONDS=%MINUTES%*60
if %SECONDS% LEQ 0 (echo Minutes must be a whole number above 0. & exit /b 1)

set "DEST=%LOCALAPPDATA%\AminoAcids"
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%CSC%" (echo Could not find the .NET Framework 4 compiler. & exit /b 1)

if not exist "%DEST%" mkdir "%DEST%"
xcopy /e /i /y /q "%~dp0..\app" "%DEST%\app" >nul || exit /b 1
"%CSC%" /nologo /target:winexe /optimize /out:"%DEST%\AminoAcids.scr" /r:System.Windows.Forms.dll /r:System.Drawing.dll "%~dp0AminoAcids.cs" || exit /b 1

rem The setting is stored as a short path because Windows mishandles spaces here.
for %%F in ("%DEST%\AminoAcids.scr") do set "SCR=%%~sF"
set "KEY=HKCU\Control Panel\Desktop"
reg add "%KEY%" /v SCRNSAVE.EXE /t REG_SZ /d "%SCR%" /f >nul || exit /b 1
reg add "%KEY%" /v ScreenSaveActive /t REG_SZ /d 1 /f >nul
reg add "%KEY%" /v ScreenSaveTimeOut /t REG_SZ /d %SECONDS% /f >nul
rem Ask for the password when it closes.
reg add "%KEY%" /v ScreenSaverIsSecure /t REG_SZ /d 1 /f >nul
rundll32.exe user32.dll,UpdatePerUserSystemParameters

echo Installed. It appears after %MINUTES% idle minutes.
echo If it does not, sign out and in once. To see it now, run:
echo   "%DEST%\AminoAcids.scr" /s
