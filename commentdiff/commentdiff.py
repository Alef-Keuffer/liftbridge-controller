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
JS_REGEX_LITERAL = r"(?:(?<=[=(:,!;?\[])|(?<=\breturn)|(?<=\bthrow)|(?<=\bcase)|(?<==>))\s*/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\[\n])+/[a-z]*"
JS = re.compile(
    JS_REGEX_LITERAL + "|" + QUOTED + r"|`(?:\\.|[^`\\])*`|//[^\r\n]*|" + BLOCK, re.S
)
CSS_URL = r"""\burl\(\s*(?:\\.|[^\s"'()\\])*\s*\)"""
CSS = re.compile(CSS_URL + "|" + QUOTED + "|" + BLOCK, re.I | re.S)
HTML = re.compile(
    r"<!--.*?-->|(<(script|style|pre|textarea|title)\b[^>]*>)(.*?)(</\2\s*>)|"
    r"""<(?:[^<>"']|"[^"]*"|'[^']*')+>""",
    re.I | re.S,
)


def web_code(source, pattern):
    literals = []

    def strip(match):
        token = match.group()
        if pattern is HTML:
            if match[1]:
                tag = match[2].lower()
                if tag in ("script", "style"):
                    literals.append(web_code(match[3], JS if tag == "script" else CSS))
                elif tag == "pre":
                    literals.append(re.sub(r"<!--.*?-->", "", match[3], flags=re.S))
                else:
                    literals.append(match[3])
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


READERS = {
    ".py": python_code,
    ".js": lambda data: web_code(data.decode(), JS),
    ".css": lambda data: web_code(data.decode(), CSS),
    ".html": lambda data: web_code(data.decode(), HTML),
}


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
        read_code = READERS.get(path.suffix)
        if read_code is None:
            continue
        checked += 1
        mode, new_mode, old, new, status = header[1:].split()
        if status == b"M" and mode == new_mode and mode in (b"100644", b"100755"):
            before = git("cat-file", "blob", old)
            after = git("cat-file", "blob", new) if args.head else path.read_bytes()
            try:
                if read_code(before) == read_code(after):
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
