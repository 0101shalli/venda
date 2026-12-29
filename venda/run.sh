#!/bin/bash
# Start Venda and keep it running. Works offline: see launch.py and deps.py.
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1

# A second copy would only compete with the one started at boot (autostart.sh).
if [ -z "${VENDA_SERVICE:-}" ] && systemctl --user is-active --quiet venda-v1 2>/dev/null; then
    echo "Venda is already running, started with the computer:"
    ./autostart.sh status
    echo "To run it here instead, first stop that copy: systemctl --user stop venda-v1"
    exit 0
fi

# The app's own Python also works if the system one is missing or broken.
for python in python3.10 python3 backend/venv/bin/python backend/.venv/bin/python python; do
    if "$python" -c 'import sys; sys.exit(sys.version_info < (3, 10))' 2>/dev/null; then
        exec "$python" launch.py "$@"
    fi
done

echo "Python 3.10 or newer was not found. Please install it and try again." >&2
exit 1
