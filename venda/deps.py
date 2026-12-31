"""Check Venda's dependencies and install them only when something is needed.

Nothing is downloaded while the installed packages satisfy
backend/requirements.txt and frontend/package-lock.json. When they do not and
the internet (or the install) is unavailable, Venda carries on with what is
already installed, as long as it can run.

Standard library only: this must work when the installed packages do not.

    python3 deps.py [backend] [frontend]      (default: both)
"""
import json
import os
import shutil
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
REQUIREMENTS = BACKEND_DIR / "requirements.txt"
IS_WINDOWS = sys.platform == "win32"
VENV_BIN = "Scripts/python.exe" if IS_WINDOWS else "bin/python"
VENV_PYTHON = BACKEND_DIR / "venv" / VENV_BIN
VITE = FRONTEND_DIR / "node_modules" / "vite" / "bin" / "vite.js"

PYPI_URL = "https://pypi.org/simple/pip/"
NPM_URL = "https://registry.npmjs.org/vite/latest"
ONLINE_TIMEOUT = 6
INSTALL_TIMEOUT = 30 * 60


def say(message):
    print(f"[deps] {message}", flush=True)


def is_online(url):
    """True if the package server answers within a few seconds."""
    answered = []

    def probe():
        try:
            urllib.request.urlopen(url, timeout=ONLINE_TIMEOUT).close()
            answered.append(True)
        except urllib.error.HTTPError:
            answered.append(True)  # it answered, so the connection works
        except Exception:
            pass

    # In a thread because a broken DNS setup can block far longer than the timeout.
    thread = threading.Thread(target=probe, daemon=True)
    thread.start()
    thread.join(ONLINE_TIMEOUT)
    return bool(answered)


def _run(command, cwd=None):
    """Run an installer; True if it succeeded."""
    env = dict(os.environ, PIP_DISABLE_PIP_VERSION_CHECK="1")
    try:
        return subprocess.run([str(c) for c in command], cwd=cwd, env=env, timeout=INSTALL_TIMEOUT).returncode == 0
    except (OSError, subprocess.TimeoutExpired) as exc:
        say(f"Command failed: {exc}")
        return False


# --- Python packages -------------------------------------------------------

def _unmet_here():
    """Requirements that the interpreter running this code does not satisfy."""
    from importlib import metadata
    try:
        from pip._vendor.packaging.requirements import Requirement
    except ImportError:
        from packaging.requirements import Requirement

    unmet = []
    for line in REQUIREMENTS.read_text(encoding="utf-8").splitlines():
        line = line.split(" #")[0].strip()
        if not line or line.startswith("#"):
            continue
        requirement = Requirement(line)
        if requirement.marker and not requirement.marker.evaluate():
            continue
        try:
            installed = metadata.version(requirement.name)
        except metadata.PackageNotFoundError:
            installed = None
        if not installed or not requirement.specifier.contains(installed, prereleases=True):
            unmet.append(f"{requirement.name} (needs {requirement.specifier or 'any version'}, "
                         f"has {installed or 'nothing'})")
    return list(dict.fromkeys(unmet))  # some are listed twice


def unmet_python(python):
    """Unmet requirements of `python`, or None if that interpreter cannot be checked."""
    try:
        result = subprocess.run([str(python), str(Path(__file__).resolve()), "--unmet"],
                                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=120)
        return json.loads(result.stdout) if result.returncode == 0 else None
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None


def install_python(python):
    """Install the requirements into `python` if any is unmet. True if all are met."""
    unmet = unmet_python(python)
    if unmet == []:
        say("Python packages are up to date.")
        return True
    say("Python packages needed: " + (", ".join(unmet) if unmet else "all"))
    if not is_online(PYPI_URL):
        say("No internet connection: Python packages were not updated.")
        return False
    if unmet is None:
        _run([python, "-m", "ensurepip"])  # pip itself may be missing
    # pip downloads everything before it changes anything, so a dropped
    # connection leaves the installed packages as they were.
    return _run([python, "-m", "pip", "install", "--timeout", "20", "-r", REQUIREMENTS])


def _runs(python, code="pass"):
    try:
        return subprocess.run([str(python), "-c", code], cwd=BACKEND_DIR, timeout=180,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


def ensure_backend():
    """Return a Python interpreter that can run the backend, or None."""
    if not _runs(VENV_PYTHON):
        # An existing but broken environment is only replaced when it can be refilled.
        if not VENV_PYTHON.parent.exists() or is_online(PYPI_URL):
            say("Creating the Python environment in backend/venv...")
            _run([sys.executable, "-m", "venv", "--clear", BACKEND_DIR / "venv"])
    if _runs(VENV_PYTHON) and install_python(VENV_PYTHON):
        return VENV_PYTHON

    for python in (VENV_PYTHON, BACKEND_DIR / ".venv" / VENV_BIN, Path(sys.executable)):
        if _runs(python, "import app"):
            say(f"Continuing with the packages already installed ({python}).")
            return python
    return None


# --- Node packages ---------------------------------------------------------

def _read_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def check_node():
    """Return (missing, outdated) package names in frontend/node_modules."""
    package = _read_json(FRONTEND_DIR / "package.json")
    locked = _read_json(FRONTEND_DIR / "package-lock.json").get("packages", {})
    installed = _read_json(FRONTEND_DIR / "node_modules" / ".package-lock.json").get("packages", {})
    missing, outdated = [], []
    for path, info in locked.items():
        if not path:
            continue
        name = path.split("node_modules/")[-1]
        if not (FRONTEND_DIR / path / "package.json").is_file():
            if not info.get("optional"):  # e.g. binaries for other systems
                missing.append(name)
        elif installed.get(path, {}).get("version") != info.get("version"):
            outdated.append(name)
    # package.json was edited without refreshing the lock file.
    for group in ("dependencies", "devDependencies"):
        wanted = package.get(group, {})
        known = locked.get("", {}).get(group, {})
        for name, version in wanted.items():
            if known.get(name) != version:
                present = (FRONTEND_DIR / "node_modules" / name / "package.json").is_file()
                (outdated if present else missing).append(name)
    return missing, outdated


def npm_command(*args):
    """The command to run npm, or None. On Windows npm is a batch file."""
    npm = shutil.which("npm")
    if npm and IS_WINDOWS and Path(npm).suffix.lower() in {".cmd", ".bat"}:
        return [os.environ.get("COMSPEC", "cmd.exe"), "/c", npm, *args]
    return [npm, *args] if npm else None


def install_node():
    """Install the frontend packages if any is needed. True if all are met."""
    missing, outdated = check_node()
    if not missing and not outdated:
        say("Frontend packages are up to date.")
        return True
    names = missing + outdated
    say(f"Frontend packages needed: {', '.join(names[:8])}{' ...' if len(names) > 8 else ''}")
    command = npm_command("install", "--no-audit", "--no-fund")
    if not command:
        say("npm was not found: frontend packages were not updated.")
        return False
    if not is_online(NPM_URL):
        say("No internet connection: frontend packages were not updated.")
        return False
    # Not "npm ci": that deletes node_modules before it downloads anything.
    return _run(command, cwd=FRONTEND_DIR)


def ensure_frontend():
    """True if the frontend dev server can run."""
    if not shutil.which("node"):
        say("Node.js was not found.")
        return False
    if install_node():
        return VITE.is_file()
    if check_node()[0] or not VITE.is_file():
        return False
    say("Continuing with the frontend packages already installed.")
    return True


def main(args):
    if args == ["--unmet"]:
        print(json.dumps(_unmet_here()))
        return 0
    if set(args) - {"backend", "frontend"}:
        print(__doc__)
        return 2
    ok = True
    if not args or "backend" in args:
        ok = ensure_backend() is not None
        if not ok:
            say("The backend cannot run: connect to the internet and try again.")
    if not args or "frontend" in args:
        if not ensure_frontend():
            say("The frontend packages are incomplete: connect to the internet and try again.")
            ok = False
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
