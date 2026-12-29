#!/bin/bash
# Start Venda and keep it running. Works offline: see launch.py and deps.py.
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1

# The app's own Python also works if the system one is missing or broken.
for python in python3.10 python3 backend/venv/bin/python backend/.venv/bin/python python; do
    if "$python" -c 'import sys; sys.exit(sys.version_info < (3, 10))' 2>/dev/null; then
        exec "$python" launch.py "$@"
    fi
done

echo "Python 3.10 or newer was not found. Please install it and try again." >&2
exit 1
