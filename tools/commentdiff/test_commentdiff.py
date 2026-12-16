import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("commentdiff.py").resolve()


class CommentDiffTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.git("init", "-q")

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.root, check=True)

    def compare(self, changes):
        for name, (old, _) in changes.items():
            (self.root / name).write_text(old, encoding="utf-8")
        self.git("add", ".")
        self.git(
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.org",
            "commit",
            "-qm",
            "base",
        )
        for name, (_, new) in changes.items():
            (self.root / name).write_text(new, encoding="utf-8")
        return subprocess.run(
            [sys.executable, SCRIPT, "HEAD"],
            cwd=self.root,
            capture_output=True,
            text=True,
        )

    def test_python_comments_and_docstrings(self):
        result = self.compare(
            {
                "a.py": (
                    '"""Old"""\ndef f():\n    "Help"\n    return 1  # old\n',
                    "# New\ndef f():\n    return 1\n",
                )
            }
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("1 file", result.stdout)

    def test_reports_every_changed_value(self):
        result = self.compare(
            {
                "a.py": ("x = 1", "x = 2"),
                "b.js": ('let x = "//old";', 'let x = "//new";'),
                "c.css": ("p { width: 1px }", "p { width: 2px }"),
                "d.html": ("<p>old</p>", "<p>new</p>"),
            }
        )
        self.assertEqual(result.returncode, 1, result.stderr)
        for name in ("a.py", "b.js", "c.css", "d.html"):
            self.assertIn(name, result.stdout)

    def test_web_comments(self):
        result = self.compare(
            {
                "a.js": ('// old\nrun("https://a"); // old', 'run("https://a");'),
                "b.css": ("/* old */\np {}", "p {}"),
                "c.html": (
                    "<!-- old -->\n<style>/* a */p {}</style><script>run();// a\n</script>",
                    "<style>p {}</style><script>run();\n</script>",
                ),
            }
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_backticks_in_regular_expressions(self):
        fence = "const fence = /`{3,}/;\n"
        result = self.compare({"fence.js": (fence + "// old\n" + fence, fence * 2)})
        self.assertEqual(result.returncode, 0, result.stdout)

    def test_literal_spelling_and_template_whitespace(self):
        result = self.compare(
            {
                "literal.py": ("x = 0x10", "x = 16"),
                "template.js": ("x = `a \nb`", "x = `a\nb`"),
            }
        )
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertIn("literal.py", result.stdout)
        self.assertIn("template.js", result.stdout)

    def test_comment_markers_and_significant_whitespace(self):
        function = r"function f(x) { return /https?:\/\//.test(x) ? 1 : 0; }"
        result = self.compare(
            {
                "match.js": (function, function.replace("1", "2")),
                "url.css": (
                    "p {background:url(/img/*1*/x.svg)}",
                    "p {background:url(/img/*2*/x.svg)}",
                ),
                "text.html": ("<pre>a\n\nb</pre>", "<pre>a\nb</pre>"),
            }
        )
        self.assertEqual(result.returncode, 1, result.stderr)
        for name in ("match.js", "url.css", "text.html"):
            self.assertIn(name, result.stdout)
