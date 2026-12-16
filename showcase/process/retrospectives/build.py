"""Render the Retrospectives page from RETROSPECTIVE.md at the process revision (grader experience, Q13, Q35).

showcase/build/offline.py runs it on the copied page folder (#409). Review warnings go to stderr.
Usage: python3 showcase/process/retrospectives/build.py FOLDER SHA DATE
"""

import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent.parent


def shown(sha, path):
    return subprocess.check_output(['git', 'show', sha + ':' + path], cwd=REPO, encoding='utf-8')


def fill(folder, sha, date):
    """Fill the copied page's accounts and summary points from the documents at revision sha of date."""
    page = Path(folder) / 'index.html'
    request = {'page': page.read_text(encoding='utf-8'), 'markdown': shown(sha, 'RETROSPECTIVE.md'),
               'agentLog': shown(sha, 'AGENT_LOG.md'), 'revision': sha, 'date': date}
    done = subprocess.run(['node', str(HERE / 'render.js')], input=json.dumps(request),
                          stdout=subprocess.PIPE, encoding='utf-8')
    if done.returncode != 0:
        raise SystemExit('render.js failed at %s' % sha[:7])
    page.write_text(done.stdout, encoding='utf-8')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    fill(*sys.argv[1:])
