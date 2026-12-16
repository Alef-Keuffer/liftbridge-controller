#!/usr/bin/env python3
"""serve: the showcase's local live mode.

    python3 site/serve.py [port]

Serves site/ on 127.0.0.1 only, never deployed. Its form runs the built
ada/bin/bridge_main on the typed scenario and plays the actual log in the
player, as the run `live`. A live run carries the safetycheck verdict only.
"""

import datetime
import functools
import html
import http.server
import json
import re
import subprocess
import sys
import tempfile
import urllib.parse
from pathlib import Path

from capture import safetycheck, tracecheck
from capture_run import ROOT, head_sha

SITE = Path(__file__).resolve().parent
BRIDGE = ROOT / 'ada' / 'bin' / 'bridge_main'
LOOPBACK_ONLY_HOST = '127.0.0.1'
PORT = 8000
SPEED = 10
RUN_TIMEOUT_S = 300
MAX_SCENARIO_BYTES = 4096
MAX_BODY = 4 * MAX_SCENARIO_BYTES
FIXED_SCENARIO_FILENAME = 'live.txt'
CONTROL = re.compile(r'[\x00-\x08\x0b-\x1f\x7f]')


def write_scenario(text, folder):
    """Write the form's scenario text into `folder` and return its path.
    Raises ValueError for a scenario too long or with control characters."""
    text = text.replace('\r\n', '\n')
    if len(text.encode('utf-8')) > MAX_SCENARIO_BYTES:
        raise ValueError(f'the scenario is longer than {MAX_SCENARIO_BYTES} bytes')
    if CONTROL.search(text):
        raise ValueError('the scenario has control characters')
    if not text.endswith('\n'):
        text += '\n'
    path = folder / FIXED_SCENARIO_FILENAME
    path.write_text(text, encoding='utf-8')
    return path


def bridge_stdin(scenario, output, speed=SPEED):
    """bridge_main's stdin: the scenario path, the output path and the speed, a line each."""
    return f'{scenario}\n{output}\n{speed}\n'


def live_run(bridge, text, folder, sha, date):
    """Run `bridge` (bridge_main) on the scenario `text` inside `folder`; return
    the run in the JSON shape of site/runs/<name>.json, named `live`, with the
    safetycheck verdict only. Raises ValueError for a refused scenario and
    RuntimeError when bridge_main fails."""
    scenario = write_scenario(text, folder)
    output = folder / 'live.actual.txt'
    done = subprocess.run([str(bridge)], input=bridge_stdin(scenario, output), text=True,
                          capture_output=True, timeout=RUN_TIMEOUT_S, check=False)
    if done.returncode != 0 or not output.exists():
        raise RuntimeError(f'bridge_main exited with {done.returncode}: check the scenario. '
                           + (done.stdout + done.stderr).strip())
    lines = [list(line) for line in tracecheck.read_actual(output)]
    safety = [str(v) for v in safetycheck.check(output)]
    return {'name': 'live', 'sha': sha, 'date': date, 'alternatives': 0,
            'runs': [{'file': output.name, 'lines': lines, 'tracecheck': None, 'safetycheck': safety}]}


EXAMPLE = 'car 1 at 0\nboat 1 at 10000\n'

FORM = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Live run</title>
<link rel="stylesheet" href="site.css">
</head>
<body>
<main class="wrap">
  <h1>Live run</h1>
  <p class="lede">Type a scenario, one event a line as in <code>scenarios/</code>. The Ada build runs it at
  speed {speed}, and the player plays its log with the safetycheck verdict. An ad-hoc scenario has no
  expected log, so there is no tracecheck verdict.</p>
  {error}
  <form method="post" action="live">
    <p><label for="scenario">Scenario</label></p>
    <p><textarea id="scenario" name="scenario" rows="12" cols="60" maxlength="{limit}">{text}</textarea></p>
    <p><button type="submit">Run</button> <a href="index.html">Captured runs</a></p>
  </form>
</main>
</body>
</html>
'''


def form_page(text=EXAMPLE, error=''):
    shown = f'<p class="note" role="alert">{html.escape(error)}</p>' if error else ''
    return FORM.format(speed=SPEED, error=shown, limit=MAX_SCENARIO_BYTES, text=html.escape(text))


def commit():
    try:
        return head_sha() or 'unknown'
    except (OSError, subprocess.CalledProcessError):
        return 'unknown'


class Handler(http.server.SimpleHTTPRequestHandler):
    """The site's files, plus the form at /live and its last run at /runs/live.json."""

    def send_text(self, status, body, kind='text/html'):
        data = body.encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', kind + '; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == '/live':
            self.send_text(200, form_page())
        elif path == '/runs/live.json':
            if self.server.live is None:
                self.send_error(404, 'no live run yet: submit a scenario at /live')
            else:
                self.send_text(200, json.dumps(self.server.live), 'application/json')
        else:
            super().do_GET()

    def do_POST(self):
        if urllib.parse.urlsplit(self.path).path != '/live':
            self.send_error(404)
            return
        try:
            length = int(self.headers.get('Content-Length', ''))
        except ValueError:
            self.send_error(411)
            return
        if not 0 <= length <= MAX_BODY:
            self.close_connection = True  # the body stays unread
            self.send_error(413, f'the form is longer than {MAX_BODY} bytes')
            return
        text = ''
        try:
            form = urllib.parse.parse_qs(self.rfile.read(length).decode('utf-8'))
            text = form.get('scenario', [''])[0]
            date = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d')
            with tempfile.TemporaryDirectory(prefix='bridge-live-') as folder:
                run = live_run(self.server.bridge, text, Path(folder), commit(), date)
        except (UnicodeDecodeError, ValueError, RuntimeError, OSError, subprocess.TimeoutExpired) as e:
            self.send_text(400, form_page(text, str(e)))
            return
        self.server.live = run
        self.send_response(303)
        self.send_header('Location', 'player.html?run=live')
        self.send_header('Content-Length', '0')
        self.end_headers()


def make_server(port=PORT, bridge=BRIDGE):
    """The server on 127.0.0.1:`port`; one request at a time, so one run at a time."""
    server = http.server.HTTPServer((LOOPBACK_ONLY_HOST, port), functools.partial(Handler, directory=str(SITE)))
    server.bridge, server.live = bridge, None
    return server


def main():
    if not BRIDGE.exists():
        print(f'ERROR {BRIDGE}: not built; run `alr build` in ada/ first', file=sys.stderr)
        return 2
    server = make_server(int(sys.argv[1]) if len(sys.argv) > 1 else PORT)
    print(f'live mode at http://{LOOPBACK_ONLY_HOST}:{server.server_address[1]}/live (Ctrl-C stops)')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('stopped')
    finally:
        server.server_close()
    return 0


if __name__ == '__main__':
    sys.exit(main())
