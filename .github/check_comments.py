"""Check ERA001 with only traceability lines exempted in the two checkers."""

import json
from pathlib import Path
import re
import subprocess
import sys

TRACEABILITY = re.compile(
    r"\s*#\s*(?:Implements|Verifies):\s*[A-Z]+\d+(?:,\s*[A-Z]+\d+)*\s*"
)


def main():
    # Ruff's task-tags also exempt assignments such as "# Implements = compute()".
    result = subprocess.run(
        [
            "ruff",
            "check",
            "--select",
            "ERA001",
            "--output-format",
            "json",
            "--config",
            'lint.task-tags=["TODO","FIXME","XXX"]',
        ],
        stdout=subprocess.PIPE,
        text=True,
    )
    if result.returncode not in (0, 1):
        return result.returncode

    failed = False
    for finding in json.loads(result.stdout):
        path = Path(finding["filename"]).relative_to(Path.cwd())
        row = finding["location"]["row"]
        if path.parent in (Path("safetycheck"), Path("scenariocheck")):
            line = path.read_text(encoding="utf-8").splitlines()[row - 1]
            if TRACEABILITY.fullmatch(line):
                continue
        print(f"{path}:{row}: ERA001 {finding['message']}")
        failed = True
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
