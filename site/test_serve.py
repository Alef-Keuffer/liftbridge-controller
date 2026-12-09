"""Tests of serve, the local live mode: the scenario file a form writes, the
stdin it gives bridge_main, and the run the player reads. A fake bridge_main
stands in for the Ada build, so the tests need no Ada.
Run: python3 -m unittest discover site
"""

import http.client
import json
import sys
import tempfile
import threading
import unittest
import urllib.parse
from pathlib import Path

import serve


class Stdin(unittest.TestCase):
    def test_three_lines_scenario_output_speed_ten(self):
        text = serve.bridge_stdin(Path('/tmp/x/live.txt'), Path('/tmp/x/live.actual.txt'))
        self.assertEqual(text, '/tmp/x/live.txt\n/tmp/x/live.actual.txt\n10\n')


class ScenarioFile(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)

    def test_form_text_becomes_scenario_file_with_unix_newlines(self):
        path = serve.write_scenario('boat 1 at 0\r\ncar 1 at 1000\r\n', self.folder)
        self.assertEqual(path.parent, self.folder)
        self.assertEqual(path.read_text(encoding='utf-8'), 'boat 1 at 0\ncar 1 at 1000\n')

    def test_missing_last_newline_is_added(self):
        path = serve.write_scenario('boat 1 at 0', self.folder)
        self.assertEqual(path.read_text(encoding='utf-8'), 'boat 1 at 0\n')

    def test_too_long_scenario_is_refused(self):
        with self.assertRaises(ValueError):
            serve.write_scenario('boat 1 at 0\n' * 1000, self.folder)
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_control_characters_are_refused(self):
        with self.assertRaises(ValueError):
            serve.write_scenario('boat 1 at 0\x00\n', self.folder)


# A fake bridge_main: reads the three stdin lines and writes a fixed actual log,
# unsafe because the road light turns green while the barriers are down (P14).
FAKE_BRIDGE = '''#!{python}
import sys
scenario, output, speed = (sys.stdin.readline().strip() for _ in range(3))
if speed != '10' or not open(scenario).read().startswith('boat'):
    sys.exit(1)
with open(output, 'w') as log:
    log.write('Out(Road, Barriers(Down))  # 0 ms\\nOut(Road, Light(Green))  # 100 ms\\n')
'''


class FakeBridge(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.bridge = self.folder / 'bridge_main'
        self.bridge.write_text(FAKE_BRIDGE.format(python=sys.executable), encoding='utf-8')
        self.bridge.chmod(0o755)


class LiveRun(FakeBridge):
    def test_run_has_the_players_shape_with_safetycheck_only(self):
        run = serve.live_run(self.bridge, 'boat 1 at 0\n', self.folder, 'abc123', '2026-12-09')
        self.assertEqual(run['name'], 'live')
        self.assertEqual((run['sha'], run['date'], run['alternatives']), ('abc123', '2026-12-09', 0))
        [only] = run['runs']
        self.assertEqual(only['lines'], [[0, 'Out(Road, Barriers(Down))'], [100, 'Out(Road, Light(Green))']])
        self.assertIsNone(only['tracecheck'])
        self.assertEqual(len(only['safetycheck']), 1)
        self.assertIn('P14', only['safetycheck'][0])

    def test_bridge_refusing_the_scenario_is_an_error(self):
        with self.assertRaises(RuntimeError):
            serve.live_run(self.bridge, 'car 1 at 0\n', self.folder, 'abc123', '2026-12-09')


class Server(FakeBridge):
    def setUp(self):
        super().setUp()
        self.server = serve.make_server(0, self.bridge)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def request(self, method, path, body=None):
        conn = http.client.HTTPConnection(*self.server.server_address, timeout=10)
        self.addCleanup(conn.close)
        headers = {'Content-Type': 'application/x-www-form-urlencoded'} if body is not None else {}
        conn.request(method, path, body, headers)
        res = conn.getresponse()
        return res, res.read().decode('utf-8')

    def test_binds_to_loopback_only(self):
        self.assertEqual(self.server.server_address[0], '127.0.0.1')

    def test_form_page_has_a_scenario_field(self):
        res, page = self.request('GET', '/live')
        self.assertEqual(res.status, 200)
        self.assertIn('name="scenario"', page)

    def test_submitted_scenario_plays_as_run_live(self):
        res, _ = self.request('POST', '/live', urllib.parse.urlencode({'scenario': 'boat 1 at 0'}))
        self.assertEqual(res.status, 303)
        self.assertEqual(res.getheader('Location'), 'player.html?run=live')
        res, body = self.request('GET', '/runs/live.json')
        self.assertEqual(res.status, 200)
        self.assertEqual(json.loads(body)['runs'][0]['lines'][1], [100, 'Out(Road, Light(Green))'])

    def test_no_live_run_before_a_submission(self):
        res, _ = self.request('GET', '/runs/live.json')
        self.assertEqual(res.status, 404)

    def test_refused_scenario_shows_the_form_with_the_reason(self):
        res, page = self.request('POST', '/live', urllib.parse.urlencode({'scenario': 'car 1 at 0'}))
        self.assertEqual(res.status, 400)
        self.assertIn('bridge_main exited with 1', page)

    def test_oversized_body_is_refused_unread(self):
        res, _ = self.request('POST', '/live', 'scenario=' + 'x' * (serve.MAX_BODY + 1))
        self.assertEqual(res.status, 413)

    def test_captured_runs_are_still_served(self):
        res, _ = self.request('GET', '/player.html')
        self.assertEqual(res.status, 200)


if __name__ == '__main__':
    unittest.main()
