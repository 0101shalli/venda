import argparse
import io
import os
import platform
import shutil
import subprocess
import sys
import tarfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FRONTEND_DIR = ROOT / "frontend"
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIST = FRONTEND_DIR / "dist"
BUILD_DIR = ROOT / "build"
DIST_DIR = ROOT / "dist"
APP_NAME = "Venda"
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
    return DIST_DIR / (f"{APP_NAME}.exe" if IS_WINDOWS else APP_NAME)


def install_backend_dependencies():
    run_command([
        sys.executable,
        "-m",
        "pip",
        "install",
        "--upgrade",
        "pip",
        "setuptools",
        "wheel",
    ])
    run_command([
        sys.executable,
        "-m",
        "pip",
        "install",
        "-r",
        str(BACKEND_DIR / "requirements.txt"),
    ])


def ensure_pyinstaller():
    try:
        import PyInstaller  # noqa: F401
    except ImportError:
        run_command([sys.executable, "-m", "pip", "install", "pyinstaller>=6.0"])


def npm_command(*args: str):
    npm = shutil.which("npm") or "npm"
    if IS_WINDOWS and Path(npm).suffix.lower() in {".cmd", ".bat"}:
        return [os.environ.get("COMSPEC", "cmd.exe"), "/c", npm, *args]
    return [npm, *args]


def build_frontend():
    if not (FRONTEND_DIR / "package.json").exists():
        raise FileNotFoundError("frontend/package.json not found")

    run_command(npm_command("install"), cwd=FRONTEND_DIR)
    run_command(npm_command("run", "build"), cwd=FRONTEND_DIR)

    if not (FRONTEND_DIST / "index.html").exists():
        raise RuntimeError("Frontend build did not produce frontend/dist/index.html")


def clean_outputs():
    target = executable_path()
    if target.exists():
        target.unlink()
    if BUILD_DIR.exists():
        shutil.rmtree(BUILD_DIR)
    for pattern in ("venda-linux-*.tar.gz", "venda-windows-*.zip"):
        for archive in DIST_DIR.glob(pattern):
            archive.unlink()
    for legacy in (DIST_DIR / "app", DIST_DIR / "app.exe"):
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


def write_linux_launcher() -> Path:
    launcher = DIST_DIR / "venda.sh"
    write_text_file(
        launcher,
        """#!/usr/bin/env bash
set -euo pipefail

HERE="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
APP="$HERE/Venda"

if [ ! -x "$APP" ]; then
  chmod +x "$APP" 2>/dev/null || true
fi

exec "$APP" "$@"
""",
        newline="\n",
        mode=0o755,
    )
    return launcher


def write_windows_launcher() -> Path:
    launcher = DIST_DIR / "Venda.bat"
    write_text_file(
        launcher,
        """@echo off
cd /d "%~dp0"
start "" "%~dp0Venda.exe" %*
""",
        newline="\r\n",
    )
    return launcher


def add_text_to_tar(tar: tarfile.TarFile, name: str, text: str):
    data = text.encode("utf-8")
    info = tarfile.TarInfo(name)
    info.size = len(data)
    info.mode = 0o644
    tar.addfile(info, io.BytesIO(data))


def package_linux(exe: Path, launcher: Path) -> Path:
    archive = DIST_DIR / f"venda-linux-{normalized_arch()}.tar.gz"
    readme = (
        "Venda - General Store IMS\n\n"
        "Run the application:\n"
        "  ./venda.sh\n\n"
        "If needed, make the launcher executable first:\n"
        "  chmod +x venda.sh Venda\n"
    )
    with tarfile.open(archive, "w:gz") as tar:
        for source, arcname, mode in ((exe, "Venda", 0o755), (launcher, "venda.sh", 0o755)):
            info = tar.gettarinfo(str(source), arcname=arcname)
            info.mode = mode
            with open(source, "rb") as handle:
                tar.addfile(info, handle)
        add_text_to_tar(tar, "README.txt", readme)
    return archive


def package_windows(exe: Path, launcher: Path) -> Path:
    archive = DIST_DIR / f"venda-windows-{normalized_arch()}.zip"
    readme = (
        "Venda - General Store IMS\r\n\r\n"
        "Double-click Venda.exe to start the application.\r\n"
        "You can also run Venda.bat.\r\n"
    )
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
        bundle.write(exe, arcname="Venda.exe")
        bundle.write(launcher, arcname="Venda.bat")
        bundle.writestr("README.txt", readme)
    return archive


def package_desktop(exe: Path, launcher: Path) -> Path:
    if current_target() == "linux":
        return package_linux(exe, launcher)
    if current_target() == "windows":
        return package_windows(exe, launcher)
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
    launcher = write_linux_launcher() if host == "linux" else write_windows_launcher()

    if args.no_package:
        print(f"Desktop build complete: {exe}")
        print(f"Launcher: {launcher}")
        return

    archive = package_desktop(exe, launcher)
    print(f"Desktop build complete: {exe}")
    print(f"Launcher: {launcher}")
    print(f"Package: {archive}")


if __name__ == "__main__":
    main()
