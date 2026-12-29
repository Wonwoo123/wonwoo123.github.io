import io
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

from scripts import check_links


class LinkChecks(unittest.TestCase):
    def test_local_links_and_missing_targets(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "index.html").write_text("""
                <a href="/research?area=tda#paper">Paper</a>
                <a href="/research#case?arc=BE">Demo</a>
                <a href="research.html#alias">Alias</a>
                <a href="/">Home</a>
                <a href="javascript:toggleAbstract('paper')">Abstract</a>
                <a href="mailto:test@example.org">Email</a>
                <meta property="og:image" content="https://wonwoo123.github.io/card.png">
                <a href="https://example.org/">External</a>
            """)
            (root / "card.png").touch()
            (root / "research.html").write_text('<script src="./demo.js"></script><li id="paper">')
            (root / "demo.js").write_text("dialog.id = 'case'; const options = {aliases: ['alias']};")
            with patch.object(check_links, "urlopen") as request, redirect_stdout(io.StringIO()):
                self.assertEqual(check_links.check(root), 0)
                request.assert_not_called()

            (root / "card.png").unlink()
            (root / "sitemap.xml").write_text("<urlset><url><loc>/missing.html</loc></url></urlset>")
            (root / "talks.html").write_text('<a href="/research#bad">x</a>\n<a href="missing.pdf">y</a>')
            with redirect_stdout(io.StringIO()) as output:
                self.assertEqual(check_links.check(root), 4)
            self.assertIn("Unknown anchor '/research#bad'", output.getvalue())
            self.assertIn("talks.html,line=2", output.getvalue())
            self.assertIn("sitemap.xml,line=1", output.getvalue())

    def test_external_links_are_deduplicated_across_html_and_dialogs(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "index.html").write_text(
                '<script src="./demo.js"></script><a href="https://example.org/a.pdf">PDF</a>'
            )
            (root / "demo.js").write_text('const note = `<a href="https://example.org/a.pdf#page=9">See p. 9</a>`;')
            with patch.object(check_links, "external_status", return_value=("warning", "HTTP 429")) as status:
                with redirect_stdout(io.StringIO()) as output:
                    self.assertEqual(check_links.check(root, external=True), 0)
                status.assert_called_once_with("https://example.org/a.pdf")
                self.assertIn("demo.js,line=1", output.getvalue())

    def test_unreachable_is_not_the_same_as_missing(self):
        url = "https://example.org/"
        for code, expected in ((404, "error"), (410, "error"), (403, "warning"),
                               (429, "warning"), (503, "warning"), (999, "warning")):
            with self.subTest(code=code), patch.object(check_links, "urlopen") as request:
                request.side_effect = HTTPError(url, code, "test", {}, io.BytesIO())
                self.assertEqual(check_links.external_status(url)[0], expected)
        with patch.object(check_links, "urlopen") as request:
            request.side_effect = [HTTPError(url, 404, "test", {}, io.BytesIO()), io.BytesIO()]
            self.assertIsNone(check_links.external_status(url))
            self.assertEqual([call.args[0].method for call in request.call_args_list], ["HEAD", "GET"])
