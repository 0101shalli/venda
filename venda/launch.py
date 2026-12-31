"""Start Venda and keep it running (used by run.sh).

- Dependencies are installed only when needed (see deps.py).
- The backend and frontend are restarted if they stop or stop answering.
- If the frontend server cannot run, the last built frontend is used instead;
  the backend serves it, and the usual address redirects there.

With --dev the backend also reloads when its code is edited. That is off by
default because a crash inside the reloader takes much longer to notice, and
saving an unfinished edit would take the app down.

Ports: STORE_API_PORT (default 8000) and STORE_WEB_PORT (default 3000). If
another program uses one, the next free port is taken.
"""
import http.server
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.request

import deps

CHECK_EVERY = 2         # seconds between checks
ANSWER_TIMEOUT = 5      # seconds to wait for an answer
MAX_MISSED = 6          # missed answers in a row before a restart
START_TIMEOUT = 120     # seconds a service may take to start
MAX_DELAY = 30          # longest pause between restarts
FRONTEND_ATTEMPTS = 3   # failed starts before using the built frontend

DIST = deps.FRONTEND_DIR / "dist" / "index.html"


def say(message):
    print(f"[venda] {message}", flush=True)


def fetch(url, header=None):
    """The page at `url`, or one of its headers; empty if it does not answer."""
    # Never through a proxy: these are addresses on this computer.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(url, timeout=ANSWER_TIMEOUT) as response:
            if header:
                return response.headers.get(header, "")
            return response.read(20000).decode("utf-8", "replace")
    except Exception:
        return ""


def backend_answers(port):
    try:
        return json.loads(fetch(f"http://127.0.0.1:{port}/api/health")).get("app") == "venda-v1"
    except (ValueError, AttributeError):
        return False


def frontend_answers(port):
    # The header is set in vite.config.ts; Venda 2's frontend does not send it.
    return fetch(f"http://localhost:{port}/", "X-Venda-Version") == "1"


def port_in_use(port):
    for host in ("127.0.0.1", "::1"):
        try:
            socket.create_connection((host, port), timeout=1).close()
            return True
        except OSError:
            pass
    return False


def choose_port(preferred, answers):
    """The preferred port if it is free or already serves Venda, else the next free one."""
    for port in range(preferred, preferred + 20):
        if not port_in_use(port) or answers(port):
            if port != preferred:
                say(f"Port {preferred} is used by another program; using {port}.")
            return port
    raise SystemExit(f"No free port found from {preferred} to {preferred + 19}.")


class Service:
    def __init__(self, name, command, cwd, env, answers):
        self.name, self.command, self.cwd, self.env, self.answers = name, command, cwd, env, answers
        self.process = None
        self.ready = False      # has answered since the last start
        self.missed = 0
        self.failures = 0       # restarts since it last ran steadily
        self.since = 0.0        # when it was started, then when it became ready
        self.retry_at = 0.0

    def start(self):
        say(f"Starting the {self.name}...")
        self.ready, self.missed, self.since = False, 0, time.monotonic()
        try:
            # Own process group, so that stop() also ends its child processes.
            self.process = subprocess.Popen(self.command, cwd=self.cwd, env=self.env,
                                            start_new_session=True)
        except OSError as exc:
            say(f"The {self.name} could not be started: {exc}")
            self.process = None

    def stop(self):
        process, self.process = self.process, None
        if process is None:
            return
        for sig in (signal.SIGTERM, getattr(signal, "SIGKILL", signal.SIGTERM)):
            try:
                if deps.IS_WINDOWS:
                    process.terminate()
                else:
                    os.killpg(process.pid, sig)
            except OSError:
                pass  # already gone
            try:
                process.wait(timeout=8)
            except subprocess.TimeoutExpired:
                pass

    def check(self):
        """Start or restart the service if necessary."""
        now = time.monotonic()
        if self.answers():
            if not self.ready:
                self.ready, self.since = True, now
                say(f"The {self.name} is ready.")
            elif now - self.since > 60:
                self.failures = 0
            self.missed = 0
            return
        if now < self.retry_at:
            return
        if self.process is not None and self.process.poll() is None:
            self.missed += 1
            waiting = self.missed < MAX_MISSED if self.ready else now - self.since < START_TIMEOUT
            if waiting:
                return
            reason = "is not answering"
        elif self.since or self.ready:
            reason = "stopped"
        else:
            self.start()  # first start
            return

        self.stop()
        self.failures += 1
        delay = min(2 ** (self.failures - 1), MAX_DELAY)
        say(f"The {self.name} {reason}. Restarting it in {delay} s.")
        self.ready, self.since, self.retry_at = False, 0.0, now + delay


def redirect_to_backend(web_port, api_port):
    """Send browsers that open the usual address to the backend's copy of the frontend."""
    class Redirect(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(307)
            self.send_header("Location", f"http://127.0.0.1:{api_port}/" + self.path.lstrip("/"))
            self.send_header("Content-Length", "0")
            self.end_headers()

        def log_message(self, *args):
            pass

    try:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", web_port), Redirect)
    except OSError:
        return
    threading.Thread(target=server.serve_forever, daemon=True).start()


def main(args):
    if set(args) - {"--dev"}:
        print(__doc__)
        return 2

    def interrupt(*_):
        raise KeyboardInterrupt

    for name in ("SIGTERM", "SIGHUP"):
        if hasattr(signal, name):
            signal.signal(getattr(signal, name), interrupt)

    services = []
    try:
        say("Checking dependencies...")
        python = deps.ensure_backend()
        if python is None:
            say("The backend packages are not installed and could not be downloaded.")
            say("Connect to the internet and run this again.")
            return 1
        frontend_ok = deps.ensure_frontend()
        if not frontend_ok and not DIST.is_file():
            say("The frontend packages are not installed and there is no built frontend to use.")
            say("Install Node.js if it is missing, connect to the internet and run this again.")
            return 1

        api_port = choose_port(int(os.getenv("STORE_API_PORT", "8000")), backend_answers)
        web_port = choose_port(int(os.getenv("STORE_WEB_PORT", "3000")), frontend_answers)
        env = dict(os.environ, STORE_API_PORT=str(api_port))

        backend = Service(
            "backend",
            [str(python), "-m", "uvicorn", "app:app", "--host", "127.0.0.1", "--port", str(api_port),
             *(["--reload"] if "--dev" in args else [])],
            str(deps.BACKEND_DIR), env, lambda: backend_answers(api_port))
        services.append(backend)
        frontend = None
        if frontend_ok:
            frontend = Service(
                "frontend",
                [shutil.which("node"), str(deps.VITE), "--port", str(web_port), "--strictPort"],
                str(deps.FRONTEND_DIR), env, lambda: frontend_answers(web_port))
            services.append(frontend)

        def use_built_frontend():
            redirect_to_backend(web_port, api_port)
            say(f"Using the last built frontend: http://127.0.0.1:{api_port}")

        if frontend is None:
            use_built_frontend()

        announced = False
        while True:
            for service in list(services):
                service.check()
            if frontend in services and frontend.failures >= FRONTEND_ATTEMPTS and DIST.is_file():
                say("The frontend server keeps failing.")
                frontend.stop()
                services.remove(frontend)
                use_built_frontend()
            if not announced and all(s.ready for s in services):
                announced = True
                address = f"http://localhost:{web_port}" if frontend in services else f"http://127.0.0.1:{api_port}"
                say(f"Venda is running. Open {address} (press Ctrl+C to stop).")
            time.sleep(CHECK_EVERY if all(s.ready for s in services) else 0.5)
    except KeyboardInterrupt:
        return 0
    finally:
        # A second Ctrl+C must not leave services behind.
        signal.signal(signal.SIGINT, signal.SIG_IGN)
        if services:
            say("Stopping Venda...")
        for service in services:
            service.stop()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
