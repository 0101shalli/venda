#!/usr/bin/env bash
#
# Venda local setup script.
#
# Run from the repository root:
#   ./setup.sh
#
# The script installs the backend Python dependencies, frontend Node
# dependencies, creates the local data directory, and prints the next steps.
# It does not require root privileges and does not start the app unless
# --start is passed.

set -euo pipefail

if [ -t 1 ]; then
  RED=$'\033[0;31m'
  GREEN=$'\033[0;32m'
  YELLOW=$'\033[1;33m'
  BLUE=$'\033[0;34m'
  NC=$'\033[0m'
else
  RED=''
  GREEN=''
  YELLOW=''
  BLUE=''
  NC=''
fi

info() { printf '%b[i]%b %s\n' "$BLUE" "$NC" "$*"; }
success() { printf '%b[ok]%b %s\n' "$GREEN" "$NC" "$*"; }
warn() { printf '%b[!]%b %s\n' "$YELLOW" "$NC" "$*"; }
error() { printf '%b[error]%b %s\n' "$RED" "$NC" "$*" >&2; }

usage() {
  cat <<'EOF'
Usage: ./setup.sh [options]

Options:
  --start            Start Venda with run.sh after setup.
  --seed             Load sample products into the database.
  --build            Build the desktop package after setup.
  --skip-backend     Do not create/update the Python virtual environment.
  --skip-frontend    Do not install/update frontend Node dependencies.
  --python PATH      Use a specific Python 3.10+ interpreter.
  -h, --help         Show this help.

Examples:
  ./setup.sh
  ./setup.sh --seed --start
  ./setup.sh --build
EOF
}

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

if [ -f "$SCRIPT_DIR/venda/backend/requirements.txt" ]; then
  APP_DIR="$SCRIPT_DIR/venda"
elif [ -f "$SCRIPT_DIR/backend/requirements.txt" ] && [ -f "$SCRIPT_DIR/frontend/package.json" ]; then
  APP_DIR="$SCRIPT_DIR"
else
  error "Could not find the Venda application directory."
  error "Run this script from the repository root (the folder containing venda/)."
  exit 1
fi

START_AFTER_SETUP=0
SEED_SAMPLE_DATA=0
BUILD_DESKTOP=0
SKIP_BACKEND=0
SKIP_FRONTEND=0
PYTHON_BIN="${PYTHON:-}"

while [ "$#" -gt 0 ]; do
  case "$1" in
    --start)
      START_AFTER_SETUP=1
      ;;
    --seed)
      SEED_SAMPLE_DATA=1
      ;;
    --build)
      BUILD_DESKTOP=1
      ;;
    --skip-backend)
      SKIP_BACKEND=1
      ;;
    --skip-frontend)
      SKIP_FRONTEND=1
      ;;
    --python)
      shift
      if [ "$#" -eq 0 ]; then
        error "--python requires a path or command name."
        exit 2
      fi
      PYTHON_BIN="$1"
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      error "Unknown option: $1"
      usage
      exit 2
      ;;
  esac
  shift
done

if [ "$(id -u)" -eq 0 ]; then
  warn "You are running setup as root. A normal user account is recommended."
fi

find_python() {
  if [ -n "$PYTHON_BIN" ]; then
    if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
      error "Python interpreter not found: $PYTHON_BIN"
      exit 1
    fi
    if ! "$PYTHON_BIN" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then
      error "Venda requires Python 3.10 or newer: $PYTHON_BIN"
      exit 1
    fi
    printf '%s' "$PYTHON_BIN"
    return
  fi

  local candidate
  for candidate in python3.10 python3 python; do
    if command -v "$candidate" >/dev/null 2>&1; then
      if "$candidate" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then
        printf '%s' "$candidate"
        return
      fi
    fi
  done

  error "Python 3.10+ was not found."
  error "Install Python 3.10.5 (see venda/.python-version) and run this script again."
  exit 1
}

PYTHON_BIN="$(find_python)"
PYTHON_VERSION="$("$PYTHON_BIN" -c 'import sys; print(".".join(map(str, sys.version_info[:3])))')"

if ! command -v node >/dev/null 2>&1; then
  error "Node.js was not found. Install Node.js 18 or newer and run this script again."
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  error "npm was not found. Install Node.js (which includes npm) and run this script again."
  exit 1
fi

NODE_VERSION="$(node --version)"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || printf '0')"
if [ "${NODE_MAJOR:-0}" -lt 18 ]; then
  error "Node.js 18 or newer is required. Found: $NODE_VERSION"
  exit 1
fi

printf '%b================================%b\n' "$BLUE" "$NC"
printf '%bVenda - local setup%b\n' "$BLUE" "$NC"
printf '%b================================%b\n' "$BLUE" "$NC"
printf '\n'
success "Application directory: $APP_DIR"
success "Python: $PYTHON_BIN ($PYTHON_VERSION)"
success "Node.js: $NODE_VERSION"
printf '\n'

if [ -n "${STORE_DB_PATH:-}" ]; then
  DATA_DIR="$STORE_DB_PATH"
else
  DATA_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/GeneralStoreIMS"
fi
mkdir -p "$DATA_DIR"
success "Data directory: $DATA_DIR"

VENV_DIR="$APP_DIR/backend/venv"
VENV_PY="$VENV_DIR/bin/python"

if [ "$SKIP_BACKEND" -eq 0 ]; then
  info "Setting up the backend..."
  if [ ! -x "$VENV_PY" ]; then
    info "Creating Python virtual environment at backend/venv..."
    "$PYTHON_BIN" -m venv "$VENV_DIR"
  fi

  if [ ! -x "$VENV_PY" ]; then
    error "The virtual environment was created but $VENV_PY is missing."
    exit 1
  fi

  info "Installing/updating Python dependencies..."
  PIP_DISABLE_PIP_VERSION_CHECK=1 "$VENV_PY" -m pip install --upgrade pip setuptools wheel
  PIP_DISABLE_PIP_VERSION_CHECK=1 "$VENV_PY" -m pip install -r "$APP_DIR/backend/requirements.txt"
  success "Backend dependencies are ready."
else
  warn "Skipping backend dependency installation."
  if [ ! -x "$VENV_PY" ]; then
    VENV_PY="$PYTHON_BIN"
    warn "No backend virtual environment found; using $PYTHON_BIN for optional commands."
  fi
fi

if [ "$SKIP_FRONTEND" -eq 0 ]; then
  info "Setting up the frontend..."
  cd "$APP_DIR/frontend"
  if [ -f package-lock.json ] && [ ! -d node_modules ]; then
    info "Installing Node dependencies with npm ci..."
    npm ci
  else
    info "Installing/updating Node dependencies with npm install..."
    npm install
  fi
  success "Frontend dependencies are ready."
else
  warn "Skipping frontend dependency installation."
fi

if [ "$SEED_SAMPLE_DATA" -eq 1 ]; then
  info "Loading sample products..."
  (cd "$APP_DIR/backend" && "$VENV_PY" seed_products.py)
  success "Sample products loaded."
fi

chmod +x "$APP_DIR/run.sh" 2>/dev/null || true
chmod +x "$SCRIPT_DIR/$(basename -- "${BASH_SOURCE[0]}")" 2>/dev/null || true

if [ "$BUILD_DESKTOP" -eq 1 ]; then
  info "Building the desktop package..."
  BUILD_ARGS=()
  if [ "$SKIP_BACKEND" -eq 0 ]; then
    BUILD_ARGS+=(--skip-deps)
  fi
  (cd "$APP_DIR" && "$VENV_PY" build.py "${BUILD_ARGS[@]}")
  success "Desktop build complete. Check the dist/ directory."
fi

printf '\n'
printf '%b================================%b\n' "$GREEN" "$NC"
printf '%bSetup complete%b\n' "$GREEN" "$NC"
printf '%b================================%b\n' "$GREEN" "$NC"
printf '\n'
printf 'Start the development servers:\n'
printf '  cd "%s" && ./run.sh\n' "$APP_DIR"
printf '\n'
printf 'Then open:\n'
printf '  Frontend: http://localhost:3000\n'
printf '  Backend:  http://localhost:8000\n'
printf '\n'
printf 'First login:\n'
printf '  Username: admin\n'
printf '  Password: admin123\n'
printf '  You will be asked to change this password on first login.\n'
printf '\n'
printf 'Database directory:\n'
printf '  %s\n' "$DATA_DIR"
printf '\n'
printf 'Documentation:\n'
printf '  %s\n' "$SCRIPT_DIR/docs/Venda_System_Documentation.txt"
printf '  %s\n' "$SCRIPT_DIR/docs/Venda_Tutorial.txt"
printf '\n'

if [ "$START_AFTER_SETUP" -eq 1 ]; then
  info "Starting Venda..."
  exec "$APP_DIR/run.sh"
fi
