@echo off
rem Start Venda from the source code on Windows and keep it running.
rem See launch.py and deps.py. Options: --dev
cd /d "%~dp0"

for %%P in ("backend\venv\Scripts\python.exe" "py -3.10" "python") do (
    %%~P -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul && (
        %%~P launch.py %*
        exit /b
    )
)
echo Python 3.10 or newer was not found. Please install it and try again.
pause
exit /b 1
