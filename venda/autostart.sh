#!/bin/bash
#
# Start Venda when the computer starts, before anyone signs in (Linux, systemd).
#
#   ./autostart.sh enable     Start at every boot
#   ./autostart.sh disable    Do not start at boot any more
#   ./autostart.sh status     Show whether it is enabled and running, and its address
#
# It is a service of this user account; no root needed:
#   systemctl --user start|stop|restart venda-v1
#   journalctl --user -u venda-v1 -f        follow its messages
#
# Venda 2 has its own service, "venda", and only works on ports 3000 and 8000.
# When it also starts at boot, this version uses 3010 and 8010 instead.
# Set STORE_WEB_PORT and STORE_API_PORT before "enable" to choose others.

set -u
SERVICE=venda-v1
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
UNIT="$UNIT_DIR/$SERVICE.service"

if ! systemctl --user show-environment >/dev/null 2>&1; then
    echo "This needs Linux with systemd. On other systems, add run.sh to the startup programs." >&2
    exit 1
fi

# At boot there is no login shell to put Node.js (nvm) and pyenv in the PATH.
service_path() {
    local node dirs=""
    node="$(command -v node)" && dirs="$(dirname "$node"):"
    [ ! -d "$HOME/.pyenv/shims" ] || dirs="$dirs$HOME/.pyenv/shims:$HOME/.pyenv/bin:"
    echo "$dirs/usr/local/bin:/usr/bin:/bin"
}

write_unit() {
    local web=3000 api=8000 setting
    if systemctl --user is-enabled --quiet venda 2>/dev/null; then
        web=3010; api=8010
    fi
    mkdir -p "$UNIT_DIR" || return 1
    {
        echo "[Unit]"
        echo "Description=Venda (version 1) - General Store IMS"
        echo "StartLimitIntervalSec=0"
        echo
        echo "[Service]"
        echo "WorkingDirectory=${APP_DIR//%/%%}" # % is special in unit files
        echo "ExecStart=/bin/bash run.sh"
        for setting in "PATH=$(service_path)" "VENDA_SERVICE=1" \
            "STORE_WEB_PORT=${STORE_WEB_PORT:-$web}" "STORE_API_PORT=${STORE_API_PORT:-$api}" \
            ${STORE_DB_PATH:+"STORE_DB_PATH=$STORE_DB_PATH"}; do
            echo "Environment=\"${setting//%/%%}\""
        done
        echo "Restart=always"
        echo "RestartSec=15"
        echo "KillMode=mixed"
        echo "TimeoutStopSec=40"
        echo
        echo "[Install]"
        echo "WantedBy=default.target"
    } > "$UNIT"
}

address() { sed -n 's/^Environment="STORE_WEB_PORT=\([0-9]*\)"$/http:\/\/localhost:\1/p' "$UNIT" 2>/dev/null; }

case "${1:-}" in
    enable)
        write_unit && systemctl --user daemon-reload && systemctl --user enable --quiet "$SERVICE" || exit 1
        echo "Venda will start with the computer, at $(address)"
        # Lets this account's services start at boot instead of at sign-in.
        if [ "$(loginctl show-user "$(id -un)" -p Linger --value 2>/dev/null)" != yes ] &&
            ! loginctl --no-ask-password enable-linger 2>/dev/null; then
            echo "It will wait until you sign in to the computer. To start it before that, run once:"
            echo "  sudo loginctl enable-linger $(id -un)"
        fi
        ;;
    disable)
        [ ! -f "$UNIT" ] || systemctl --user disable --quiet "$SERVICE"
        rm -f "$UNIT"
        systemctl --user daemon-reload
        echo "Venda will not start with the computer. If it is running now, it keeps running."
        ;;
    status)
        echo "At boot:  $(systemctl --user is-enabled "$SERVICE" 2>/dev/null || true)"
        echo "Now:      $(systemctl --user is-active "$SERVICE")"
        echo "Address:  $(address)"
        ;;
    *)
        echo "Usage: ./autostart.sh enable|disable|status"
        exit 2
        ;;
esac
