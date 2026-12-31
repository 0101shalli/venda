# Venda

Powered by Shalli.

Venda is a secure, cross-platform desktop management system tailored for general retail stores. Built using React, Python, and SQLite, it offers role-based dashboards for admins, managers, and cashiers. Venda handles inventory tracking, barcode scanning, thermal printing, and comprehensive sales analytics with ease.

## Setup

From the repository root, run the setup script:

```bash
chmod +x setup.sh
./setup.sh
```

On Windows, install Python 3.10 and Node.js, then go to the next step; `run.bat` does the setup on the first start.

## Run the system

1. Open a terminal and navigate to the application folder:

   ```bash
   cd venda
   ```

2. Start the frontend and backend together:

   ```bash
   ./run.sh    # Windows: run.bat
   ```

3. Open the app in your browser:

   - Frontend: `http://localhost:3000`
   - Backend API: `http://localhost:8000`

   `run.sh` prints the address if another program already uses a port.

4. Stop the system by pressing `Ctrl+C` in the terminal.

Venda works offline. `run.sh` downloads dependencies only when some are missing or out of date and there is an internet connection. It also restarts the backend or frontend if one stops. Use `./run.sh --dev` to reload the backend when its code changes.

To start Venda after every reboot (Linux), run `./autostart.sh enable` once; it prints the address to open. That copy runs in the background: use `systemctl --user restart venda-v1` to apply an update and `systemctl --user stop venda-v1` to stop it.

## Desktop packages

`python build.py` builds and tests a package for the system it runs on, in `dist/`:

- Linux: `venda-linux-x86_64.tar.gz`. Extract it and run `Venda/venda.sh`.
- Windows: `venda-windows-x86_64.zip`. Extract all of it and run `Venda\Venda.exe`. It opens in its own window, or in the browser if the window does not work (the reason is in `%APPDATA%\GeneralStoreIMS\venda.log`).

A Linux package only runs on systems at least as recent as the one that built it. To distribute Venda, use the packages made by the GitHub Actions workflow "Build desktop packages".

## Documentation

- `../docs/Venda_System_Documentation.txt` and `.docx`
- `../docs/Venda_Tutorial.txt`
