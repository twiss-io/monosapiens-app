@echo off
setlocal
"%LOCALAPPDATA%\Monosapiens-Full\venv\Scripts\python.exe" -I -B -X utf8 "%~dp0integration\start_native.py" --devices
if errorlevel 1 pause
endlocal
