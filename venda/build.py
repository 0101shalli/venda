import argparse
import json
import os
import platform
import re
import shutil
import socket
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

import deps

ROOT = Path(__file__).resolve().parent
FRONTEND_DIR = ROOT / "frontend"
FRONTEND_DIST = FRONTEND_DIR / "dist"
BUILD_DIR = ROOT / "build"
DIST_DIR = ROOT / "dist"
APP_NAME = "Venda"
APP_DIR = DIST_DIR / APP_NAME  # everything the packaged app needs
IS_WINDOWS = sys.platform == "win32"


def run_command(command, cwd=None):
    printable = " ".join(str(part) for part in command)
    print(f"Running: {printable}")
    subprocess.check_call([str(part) for part in command], cwd=str(cwd) if cwd else None)


def current_target() -> str:
    if IS_WINDOWS:
        return "windows"
    if sys.platform.startswith("linux"):
        return "linux"
    return platform.system().lower()


def normalized_arch() -> str:
    machine = platform.machine().lower()
    if machine in {"amd64", "x86_64", "x64"}:
        return "x86_64"
    if machine in {"arm64", "aarch64"}:
        return "arm64"
    return "".join(char for char in machine if char.isalnum()) or "unknown"


def executable_path() -> Path:
    return APP_DIR / (f"{APP_NAME}.exe" if IS_WINDOWS else APP_NAME)


def install_backend_dependencies():
    if not deps.install_python(sys.executable):
        raise RuntimeError("The Python packages needed for the build could not be installed")


def ensure_pyinstaller():
    try:
        import PyInstaller  # noqa: F401
    except ImportError:
        run_command([sys.executable, "-m", "pip", "install", "pyinstaller>=6.0"])


def npm_command(*args: str):
    return deps.npm_command(*args) or ["npm", *args]


def build_frontend():
    if not (FRONTEND_DIR / "package.json").exists():
        raise FileNotFoundError("frontend/package.json not found")

    if not deps.install_node():
        raise RuntimeError("The frontend packages needed for the build could not be installed")
    run_command(npm_command("run", "build"), cwd=FRONTEND_DIR)

    if not (FRONTEND_DIST / "index.html").exists():
        raise RuntimeError("Frontend build did not produce frontend/dist/index.html")


def clean_outputs():
    if APP_DIR.is_dir():
        shutil.rmtree(APP_DIR)
    if BUILD_DIR.exists():
        shutil.rmtree(BUILD_DIR)
    for pattern in ("venda-linux-*.tar.gz", "venda-windows-*.zip"):
        for archive in DIST_DIR.glob(pattern):
            archive.unlink()
    for legacy in (APP_DIR, *(DIST_DIR / name for name in ("app", "app.exe", "Venda.exe", "Venda.bat", "venda.sh"))):
        if legacy.exists():
            legacy.unlink()


def build_desktop():
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    run_command([
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--distpath",
        str(DIST_DIR),
        "--workpath",
        str(BUILD_DIR),
        str(ROOT / "app.spec"),
    ], cwd=ROOT)

    target = executable_path()
    if not target.exists():
        raise RuntimeError(f"PyInstaller did not create {target}")
    if not IS_WINDOWS:
        target.chmod(0o755)
    return target


def write_text_file(path: Path, text: str, *, newline: str | None = None, mode: int | None = None):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline=newline) as handle:
        handle.write(text)
    if mode is not None:
        path.chmod(mode)


def smoke_test(exe: Path):
    """Start the packaged app as a user would and check that it really works."""
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as data_dir:
        env = dict(os.environ, STORE_DB_PATH=data_dir, STORE_API_PORT=str(port))
        if not IS_WINDOWS:  # there the window is tested too
            env["VENDA_NO_WINDOW"] = "1"
        # The Windows program has no console. It writes to venda.log, unless it
        # is given an output as here.
        output = Path(data_dir) / "output.txt"
        logs = (output, Path(data_dir) / "venda.log")

        def messages():
            return "".join(path.read_text(encoding="utf-8", errors="replace") for path in logs if path.exists())

        def fail(message):
            raise RuntimeError(f"The packaged app does not work: {message}\n{messages()}")

        print("Testing the package...")
        with open(output, "ab") as out:
            if subprocess.run([str(exe), "--check"], env=env, timeout=300, stdout=out, stderr=out).returncode != 0:
                fail("a part of it is missing")
            process = subprocess.Popen([str(exe)], env=env, stdout=out, stderr=out)
        try:
            url = f"http://127.0.0.1:{port}"
            opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            deadline = time.monotonic() + 90
            while True:
                try:
                    with opener.open(f"{url}/api/health", timeout=5) as response:
                        assert json.load(response) == {"app": "venda-v1"}
                    break
                except OSError:
                    if process.poll() is not None:
                        fail("it stopped while starting")
                    if time.monotonic() > deadline:
                        fail("it did not start within 90 seconds")
                    time.sleep(0.5)
            with opener.open(f"{url}/sales", timeout=10) as response:
                page = response.read().decode()
            script = re.search(r'src="(/assets/[^"]+\.js)"', page)
            if not script:
                fail("the frontend is missing")
            with opener.open(url + script[1], timeout=10) as response:
                if "javascript" not in response.headers["Content-Type"]:
                    fail("scripts are sent with the wrong type")
            request = urllib.request.Request(
                f"{url}/api/login", json.dumps({"username": "admin", "password": "admin123"}).encode(),
                {"Content-Type": "application/json"})
            try:
                response = opener.open(request, timeout=20)
            except urllib.error.HTTPError as exc:
                response = exc  # 403 with a token: the first sign-in must change the password
            with response:
                if not json.load(response).get("token"):
                    fail("signing in does not work")
            deadline = time.monotonic() + 60
            while IS_WINDOWS and "The window shows the app." not in messages():
                if time.monotonic() > deadline:
                    fail("its window stays empty")
                time.sleep(0.5)
        finally:
            process.terminate()
            process.wait(timeout=30)
        print(messages())
    print("The package works.")


def write_linux_launcher() -> Path:
    launcher = APP_DIR / "venda.sh"
    write_text_file(
        launcher,
        """#!/usr/bin/env bash
set -euo pipefail

HERE="$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")" && pwd)"
[ -x "$HERE/Venda" ] || chmod +x "$HERE/Venda" 2>/dev/null || true
exec "$HERE/Venda" "$@"
""",
        newline="\n",
        mode=0o755,
    )
    write_text_file(APP_DIR / "README.txt", (
        "Venda - Powered by Shalli\n\n"
        "Keep all the files of this folder together. To start Venda:\n"
        "  ./venda.sh\n\n"
        "It opens in your web browser. Press Ctrl+C in the terminal to stop it.\n"
        "Your data is kept in ~/.config/GeneralStoreIMS, not in this folder.\n"
    ), newline="\n")
    return launcher


def write_windows_launcher() -> Path:
    launcher = APP_DIR / "Venda.bat"
    write_text_file(
        launcher,
        """@echo off
cd /d "%~dp0"
start "" "%~dp0Venda.exe" %*
""",
        newline="\r\n",
    )
    write_text_file(APP_DIR / "README.txt", (
        "Venda - Powered by Shalli\n\n"
        "1. Extract the whole zip file first. Venda.exe does not work without the\n"
        "   _internal folder next to it.\n"
        "2. Double-click Venda.exe. For a desktop icon, right-click it and choose\n"
        "   Send to > Desktop (create shortcut).\n\n"
        "Without the Microsoft Edge WebView2 Runtime, or if the window stays empty for\n"
        "30 seconds, Venda opens in your web browser.\n"
        "Your data is kept in %APPDATA%\\GeneralStoreIMS, not in this folder. If Venda\n"
        "does not start, the reason is in venda.log there.\n"
    ), newline="\r\n")
    return launcher


def package_linux() -> Path:
    archive = DIST_DIR / f"venda-linux-{normalized_arch()}.tar.gz"
    with tarfile.open(archive, "w:gz") as tar:
        tar.add(APP_DIR, arcname=APP_NAME)
    return archive


def package_windows() -> Path:
    archive = DIST_DIR / f"venda-windows-{normalized_arch()}.zip"
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
        for path in sorted(APP_DIR.rglob("*")):
            if path.is_file():
                bundle.write(path, arcname=Path(APP_NAME) / path.relative_to(APP_DIR))
    return archive


def package_desktop() -> Path:
    if current_target() == "linux":
        return package_linux()
    if current_target() == "windows":
        return package_windows()
    raise RuntimeError(f"Packaging is not implemented for {platform.system()}")


def parse_args():
    parser = argparse.ArgumentParser(description="Build Venda for the current desktop platform.")
    parser.add_argument(
        "--target",
        choices=["current", "linux", "windows"],
        default="current",
        help="Target platform. PyInstaller cannot cross-compile, so it must match the host OS.",
    )
    parser.add_argument("--skip-frontend", action="store_true", help="Reuse the existing frontend/dist build.")
    parser.add_argument("--skip-deps", action="store_true", help="Skip installing Python dependencies.")
    parser.add_argument("--no-package", action="store_true", help="Build the executable without creating an archive.")
    parser.add_argument("--clean", action="store_true", help="Remove build/ and dist/ before building.")
    return parser.parse_args()


def main():
    args = parse_args()
    host = current_target()
    if args.target != "current" and args.target != host:
        raise SystemExit(
            f"Cannot build a {args.target} package on {host}: PyInstaller does not cross-compile. "
            "Run build.py on the target OS or use the GitHub Actions workflow."
        )

    if args.clean:
        if DIST_DIR.exists():
            shutil.rmtree(DIST_DIR)
        if BUILD_DIR.exists():
            shutil.rmtree(BUILD_DIR)
    else:
        clean_outputs()

    if not args.skip_deps:
        install_backend_dependencies()
    ensure_pyinstaller()

    if args.skip_frontend:
        if not (FRONTEND_DIST / "index.html").exists():
            raise RuntimeError("--skip-frontend was used but frontend/dist/index.html does not exist")
    else:
        build_frontend()

    exe = build_desktop()
    smoke_test(exe)
    launcher = write_linux_launcher() if host == "linux" else write_windows_launcher()

    if args.no_package:
        print(f"Desktop build complete: {exe}")
        print(f"Launcher: {launcher}")
        return

    archive = package_desktop()
    print(f"Desktop build complete: {exe}")
    print(f"Launcher: {launcher}")
    print(f"Package: {archive}")


if __name__ == "__main__":
    main()
