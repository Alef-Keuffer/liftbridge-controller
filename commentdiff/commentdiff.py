"""Check tracked changes from BASE to the working tree or a specified revision."""

import argparse
import ast
import io
import os
import re
import subprocess
import sys
import tokenize
from pathlib import Path


def python_code(source):
    lines = source.splitlines(keepends=True)
    for node in ast.walk(ast.parse(source)):
        if not isinstance(
            node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)
        ):
            continue
        if ast.get_docstring(node, clean=False) is None:
            continue
        doc = node.body[0]
        start, end = doc.lineno - 1, doc.end_lineno - 1
        lines[start] = lines[start][: doc.col_offset] + lines[end][doc.end_col_offset :]
        lines[start + 1 : end + 1] = [b""] * (end - start)
    ignored = (tokenize.COMMENT, tokenize.NL)
    tokens = tokenize.tokenize(io.BytesIO(b"".join(lines)).readline)
    return [(t.type, t.string) for t in tokens if t.type not in ignored]


QUOTED = r"""(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')"""
BLOCK = r"/\*.*?\*/"
REGEX = r"(?<=[=(:,!;?\[])\s*/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\[\n])+/[a-z]*"
JS = re.compile(REGEX + "|" + QUOTED + r"|`(?:\\.|[^`\\])*`|//[^\r\n]*|" + BLOCK, re.S)
CSS = re.compile(QUOTED + "|" + BLOCK, re.S)
HTML = re.compile(
    r"<!--.*?-->|(<(script|style)\b[^>]*>)(.*?)(</\2\s*>)|"
    r"""<(?:[^<>"']|"[^"]*"|'[^']*')+>""",
    re.I | re.S,
)


def web_code(source, pattern):
    literals = []

    def strip(match):
        token = match.group()
        if pattern is HTML:
            if match[1]:
                syntax = JS if match[2].lower() == "script" else CSS
                literals.append(web_code(match[3], syntax))
                return match[1] + match[4]
            return "" if token.startswith("<!--") else token
        if token.startswith(("//", "/*")):
            return ""
        literals.append(token)
        return "@"

    code = pattern.sub(strip, source)
    return "\n".join(
        line.rstrip() for line in code.splitlines() if line.strip()
    ), literals


def code(path, data):
    if path.suffix == ".py":
        return python_code(data)
    return web_code(data.decode(), {".js": JS, ".css": CSS, ".html": HTML}[path.suffix])


def git(*args):
    return subprocess.check_output(["git", *args])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base")
    parser.add_argument("head", nargs="?")
    args = parser.parse_args()
    revisions = [
        git("rev-parse", "--verify", "--end-of-options", rev + "^{commit}")
        .strip()
        .decode()
        for rev in (args.base, args.head)
        if rev is not None
    ]
    os.chdir(os.fsdecode(git("rev-parse", "--show-toplevel").rstrip(b"\n")))
    diff = git("diff", "--raw", "--no-abbrev", "--no-renames", "-z", *revisions, "--")
    fields = iter(diff.split(b"\0")[:-1])
    checked = bad = 0
    for header, name in zip(fields, fields):
        path = Path(os.fsdecode(name))
        if path.suffix not in (".py", ".js", ".css", ".html"):
            continue
        checked += 1
        mode, new_mode, old, new, status = header[1:].split()
        if status == b"M" and mode == new_mode and mode in (b"100644", b"100755"):
            before = git("cat-file", "blob", old)
            after = git("cat-file", "blob", new) if args.head else path.read_bytes()
            try:
                if code(path, before) == code(path, after):
                    continue
            except (SyntaxError, ValueError, tokenize.TokenError) as error:
                print(f"{path}: {error}", file=sys.stderr)
        print(f"Non-comment change: {path}")
        bad += 1
    print(f"{checked} file(s) checked, {bad} non-comment change(s)")
    return int(bool(bad))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, SyntaxError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"commentdiff: {error}")
