"""Offline regression checks for the weekly Zotero refresh."""

import json
import re
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

import update_publications as sync


TEMPLATE = """<head>
<!-- zotero-sync-metadata -->
<!-- /zotero-sync-metadata -->
</head>
<h2>Handwritten overview</h2>
<!-- zotero-sync-published -->
<!-- /zotero-sync-published -->
<!-- zotero-sync-preprints -->
<!-- /zotero-sync-preprints -->"""

PAPER = {
    "data": {
        "itemType": "preprint",
        "title": "Counts & bounds </script>",
        "creators": [{"creatorType": "author", "firstName": "Wonwoo", "lastName": "Kang"}],
        "DOI": "10.48550/arXiv.2405.13302",
        "date": "2026-10-30",
    },
    "bibtex": "@misc{demo, year = {2026}}",
}


def response(items, version="1"):
    headers = {"Total-Results": "2", "Last-Modified-Version": version}
    return Mock(status_code=200, headers=headers, json=Mock(return_value=items))


class PublicationTests(unittest.TestCase):
    def setUp(self):
        requests = patch.object(sync.requests, "get", side_effect=AssertionError("Unexpected HTTP request"))
        self.get = requests.start()
        self.addCleanup(requests.stop)

    @patch.dict("os.environ", ZOTERO_USER_ID="1", ZOTERO_COLLECTION_ID="C", ZOTERO_API_KEY="test")
    def test_pagination_requires_one_complete_snapshot(self):
        attachment = {"data": {"itemType": "attachment"}}
        self.get.side_effect = [response([PAPER]), response([attachment])]
        self.assertEqual(sync.fetch_items(), [PAPER, attachment])
        self.assertEqual([call.kwargs["params"]["start"] for call in self.get.call_args_list], [0, 1])
        for last in (response([]), response([attachment], version="2"), response([attachment], version=None)):
            self.get.side_effect = [response([PAPER]), last]
            with self.assertRaises(ValueError):
                sync.fetch_items()

    def test_metadata_and_html_use_first_submission(self):
        page = sync.build_page(TEMPLATE, [PAPER], "")
        self.assertEqual(sync.build_page(page, [PAPER], ""), page)
        self.assertIn("<h2>Handwritten overview</h2>", page)
        self.assertIn("Counts &amp; bounds &lt;/script&gt;", page)
        self.assertIn('<span class="paper-year">2024</span>', page)
        self.assertIn('href="https://arxiv.org/pdf/2405.13302"', page)
        self.assertIn(PAPER["bibtex"], page)
        script = re.search(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', page, re.S)
        self.assertIsNotNone(script)
        article = json.loads(script[1])["mainEntity"]["itemListElement"][0]["item"]
        self.assertEqual(article["@type"], "ScholarlyArticle")
        self.assertEqual(article["url"], "https://wonwoo123.github.io/research#transport-free-bounds")
        self.assertEqual(article["datePublished"], "2024-05-22")
        self.assertEqual(article["identifier"], "doi:" + PAPER["data"]["DOI"])
        self.assertEqual(article["name"], PAPER["data"]["title"])
        self.assertEqual(article["author"][0]["name"], "Wonwoo Kang")

    def test_invalid_sync_preserves_existing_file(self):
        original = sync.build_page(TEMPLATE, [PAPER], "")
        replacement = dict(PAPER, data=dict(PAPER["data"], DOI="10.48550/arXiv.2409.04957"))
        with TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "talks.html").write_text("", encoding="utf-8")
            page = root / "research.html"
            page.write_text(original, encoding="utf-8")
            with patch.object(sync, "Path", side_effect=lambda name: root / name):
                for items in ([], [{}], [PAPER, PAPER], [replacement]):
                    with self.subTest(items=items), patch.object(sync, "fetch_items", return_value=items):
                        with self.assertRaises(ValueError):
                            sync.sync()
                        self.assertEqual(page.read_text(encoding="utf-8"), original)

    def test_journal_publication_keeps_the_preprint_link(self):
        preprint = sync.build_page(TEMPLATE, [PAPER], "")
        journal = dict(PAPER, data=dict(
            PAPER["data"], itemType="journalArticle", publicationTitle="Test Journal",
            DOI="10.1234/example", extra="arXiv:2405.13302",
        ))
        page = sync.build_page(preprint, [journal], "")
        self.assertIn('<li id="transport-free-bounds"', page)
        self.assertIn('<span class="paper-year">2026</span>', page)
        self.assertIn('"creativeWorkStatus": "Published"', page)
        self.assertIn('"datePublished": "2026"', page)
        self.assertIn('href="https://doi.org/10.1234/example"', page)
        self.assertIn('href="https://arxiv.org/abs/2405.13302"', page)
        self.assertIn('href="https://arxiv.org/pdf/2405.13302"', page)

    def test_journal_doi_supplies_arxiv_links_without_extra_field(self):
        journal = dict(PAPER, data=dict(
            PAPER["data"], itemType="journalArticle", publicationTitle="European Journal of Combinatorics",
            DOI="10.1016/j.ejc.2026.104392",
        ))
        talks = '<section id="unimodality"><time>Jul 2026</time><time>Jun 2026</time><time>Mar 2025</time></section>'
        page = sync.build_page(TEMPLATE, [journal], talks)
        self.assertIn('href="https://doi.org/10.1016/j.ejc.2026.104392"', page)
        self.assertIn('href="https://arxiv.org/abs/2508.04396"', page)
        self.assertIn('href="https://arxiv.org/pdf/2508.04396"', page)
        self.assertIn('"contentUrl": "https://arxiv.org/pdf/2508.04396"', page)
        self.assertIn('href="/talks#unimodality">3 presentations</a>', page)
        self.assertEqual(sync.build_page(page, [journal], talks), page)

    def test_incomplete_feed_or_damaged_markers_stop_refresh(self):
        unknown = dict(PAPER, data=dict(PAPER["data"], DOI="10.48550/arXiv.2612.99999"))
        self.get.side_effect = [Mock(content=b"<feed/>")]
        with self.assertRaisesRegex(ValueError, "Missing arXiv submission dates"):
            sync.build_page(TEMPLATE, [unknown], "")
        for damaged in (TEMPLATE.replace("<!-- /zotero-sync-published -->", ""), TEMPLATE * 2):
            with self.assertRaisesRegex(ValueError, "markers"):
                sync.build_page(damaged, [PAPER], "")


if __name__ == "__main__":
    unittest.main()
