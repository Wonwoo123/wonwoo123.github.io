"""Verify the checked-in HTML, including the result of a Zotero refresh."""

import json
import re
import struct
import unittest
from html import unescape
from html.parser import HTMLParser
from xml.etree import ElementTree

from scripts.check_links import ROOT, SITE


class Head(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.meta = {}
        self.canonicals = []
        self.structured = []
        self.in_json = False
        self.feed(source.partition("</head>")[0])
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta":
            key = attrs.get("property") or attrs.get("name")
            if key:
                self.meta.setdefault(key, []).append(attrs.get("content"))
        elif tag == "link" and attrs.get("rel") == "canonical":
            self.canonicals.append(attrs["href"])
        elif tag == "script":
            self.in_json = attrs.get("type") == "application/ld+json"

    def handle_data(self, data):
        if self.in_json:
            self.structured.append(json.loads(data))

    def handle_endtag(self, tag):
        if tag == "script":
            self.in_json = False


class SiteMetadata(unittest.TestCase):
    def test_sitemap_and_share_cards(self):
        urls = [e.text for e in ElementTree.parse(ROOT / "sitemap.xml").iterfind(".//{*}loc")]
        self.assertIn(SITE, urls)
        for url in urls:
            with self.subTest(url=url):
                self.assertTrue(url.startswith(SITE))
                slug = url.removeprefix(SITE) or "index"
                path = ROOT / (slug + ".html")
                head = Head(path.read_text(encoding="utf-8"))
                self.assertEqual(head.canonicals, [url])
                self.assertEqual([obj["url"] for obj in head.structured], [url])
                meta = head.meta
                if url == SITE:
                    self.assertTrue(meta["google-site-verification"][0])
                self.assertEqual(meta["og:url"], [url])
                self.assertEqual(meta["twitter:card"], ["summary_large_image"])
                for field in ("title", "description", "image", "image:alt"):
                    self.assertTrue(meta["og:" + field][0])
                    self.assertEqual(meta["twitter:" + field], meta["og:" + field])
                image, = meta["og:image"]
                self.assertTrue(image.startswith(SITE))
                with (ROOT / image.removeprefix(SITE)).open("rb") as png:
                    header = png.read(24)
                self.assertEqual(header[:8], b"\x89PNG\r\n\x1a\n")
                dimensions = tuple(int(meta["og:image:" + side][0]) for side in ("width", "height"))
                self.assertEqual(struct.unpack(">II", header[16:]), dimensions)

    def test_paper_metadata_matches_visible_list(self):
        source = (ROOT / "research.html").read_text(encoding="utf-8")
        collection = Head(source).structured[0]["mainEntity"]
        rows = re.findall(r'<li id="([^"]+)" data-area=(.*?)</li>', source, re.S)
        self.assertTrue(rows)
        self.assertEqual(collection["numberOfItems"], len(rows))
        entries = collection["itemListElement"]
        self.assertEqual(len(entries), len(rows))
        for i, ((fragment, row), entry) in enumerate(zip(rows, entries), 1):
            article = entry["item"]
            self.assertEqual(entry["position"], i)
            self.assertEqual(article["@type"], "ScholarlyArticle")
            self.assertEqual(article["@id"], SITE + "research#" + fragment)
            self.assertEqual(article["url"], article["@id"])
            year = re.search(r'class="paper-year">(\d{4})<', row)[1]
            self.assertEqual(article["datePublished"][:4], year)
            title = re.search(r"<h3>(.*?)</h3>", row, re.S)[1]
            plain = unescape(re.sub(r"<[^>]*>", "", title))
            self.assertEqual(article["name"], re.sub(r"\$([a-zA-Z])\$", r"\1", plain))
            self.assertTrue(article["author"])
