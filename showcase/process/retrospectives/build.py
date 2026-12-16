"""Render the Retrospectives page from RETROSPECTIVE.md at the process revision (grader experience, Q13, Q35).

showcase/build/offline.py runs it on the copied page folder (#409). Review warnings go to stderr.
Usage: python3 showcase/process/retrospectives/build.py FOLDER SHA DATE
"""

import subprocess
import sys
from pathlib import Path

from render import fill as render, team_of

REPO = Path(__file__).resolve().parent.parent.parent.parent


def shown(sha, path):
    return subprocess.check_output(['git', 'show', sha + ':' + path], cwd=REPO, encoding='utf-8')


def fill(folder, sha, date):
    """Fill the copied page's accounts and summary points from the documents at revision sha of date."""
    page = Path(folder) / 'index.html'
    text = render(page.read_text(encoding='utf-8'), shown(sha, 'RETROSPECTIVE.md'), team_of(shown(sha, 'AGENT_LOG.md')),
                  sha, date, lambda message: print(message, file=sys.stderr))
    page.write_text(text, encoding='utf-8')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    fill(*sys.argv[1:])
