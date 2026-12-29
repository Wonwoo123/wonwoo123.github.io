"""Check local pages and assets. Add --external for a live HTTP check."""

import argparse
import re
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from html import unescape
from html.parser import HTMLParser
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urljoin, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree


ROOT = Path(__file__).resolve().parents[1]
SITE = "https://wonwoo123.github.io/"


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.path = path
        self.ids = set()
        self.links = []
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        for key in ("href", "src", "poster"):
            if attrs.get(key):
                self.links.append((self.path.name, self.getpos()[0], attrs[key]))
        if tag == "meta" and (attrs.get("property") or attrs.get("name")) in (
            "og:image", "og:image:secure_url", "twitter:image", "og:url"
        ):
            self.links.append((self.path.name, self.getpos()[0], attrs.get("content", "")))

        # The research dialogs and their paper references live in JS templates.
        # Read only literal values from this page's scripts, without running JS.
        if tag == "script" and attrs.get("src"):
            src = attrs["src"].split("?", 1)[0]
            if re.fullmatch(r"(?:\.?/)?[\w.-]+\.js", src):
                path = self.path.parent / src.lstrip("/")
                if path.resolve().parent == self.path.parent and path.is_file():
                    self.read_script(path)

    def read_script(self, path):
        code = path.read_text(encoding="utf-8")
        self.ids.update(re.findall(r"""dialog\.id\s*=\s*['"]([\w-]+)['"]""", code))
        for aliases in re.findall(r"aliases:\s*\[([^\]]+)\]", code):
            self.ids.update(re.findall(r"""['"]([\w-]+)['"]""", aliases))
        for match in re.finditer(r"""<a\s+[^>]*?href=['"]([^'"]+)['"]""", code):
            if "${" not in match[1]:
                self.links.append((path.name, code.count("\n", 0, match.start()) + 1, unescape(match[1])))


def external_status(url):
    # Confirm HEAD failures using a streamed GET. Never download the PDF body.
    for method in ("HEAD", "GET"):
        try:
            request = Request(url, method=method, headers={"User-Agent": f"LinkCheck/1.0 (+{SITE})"})
            with urlopen(request, timeout=10):
                return None
        except HTTPError as error:
            error.close()
            if method == "HEAD" and error.code in (400, 403, 404, 405, 410, 501):
                continue
            severity = "error" if error.code in (404, 410) else "warning"
            return severity, f"HTTP {error.code}"
        except (HTTPException, URLError, OSError, ValueError) as error:
            return "warning", str(error)


def check(root, external=False):
    root = root.resolve()
    pages = {path.name: Page(path) for path in sorted(root.glob("*.html"))}
    if "index.html" not in pages:
        raise ValueError("Missing index.html")
    remote = defaultdict(list)
    failures = warnings = local = 0

    def report(severity, source, line, message):
        nonlocal failures, warnings
        failures += severity == "error"
        warnings += severity == "warning"
        message = message.replace("%", "%25").replace("\n", "%0A").replace("\r", "%0D")
        print(f"::{severity} file={source},line={line}::{message}")

    sitemap = root / "sitemap.xml"
    if sitemap.is_file():
        xml = sitemap.read_text(encoding="utf-8")
        try:
            for loc in ElementTree.fromstring(xml).iterfind(".//{*}loc"):
                url = (loc.text or "").strip()
                line = xml.count("\n", 0, max(0, xml.find(url))) + 1
                pages["index.html"].links.append((sitemap.name, line, url))
        except ElementTree.ParseError as error:
            report("error", sitemap.name, error.position[0], str(error))

    for page in pages.values():
        for source, line, href in page.links:
            try:
                target = urlsplit(urljoin(SITE + page.path.name, href))
            except ValueError:
                report("error", source, line, f"Malformed URL {href!r}")
                continue
            if target.scheme not in ("http", "https"):
                continue  # mailto:, javascript:, etc.
            if target.hostname != urlsplit(SITE).hostname:
                remote[target._replace(fragment="").geturl()].append((source, line))
                continue

            local += 1
            key = unquote(target.path).lstrip("/")
            if not key or key.endswith("/"):
                key += "index.html"
            elif key + ".html" in pages:
                key += ".html"
            path = (root / key).resolve()
            fragment = unquote(target.fragment).split("?", 1)[0]
            if not href or not path.is_relative_to(root) or not path.is_file():
                report("error", source, line, f"Missing local target {href!r}")
            elif fragment and key in pages and fragment not in pages[key].ids:
                report("error", source, line, f"Unknown anchor {href!r}")

    if external:
        with ThreadPoolExecutor(max_workers=4) as workers:
            for url, status in zip(remote, workers.map(external_status, remote)):
                if status:
                    severity, reason = status
                    for source, line in remote[url]:
                        report(severity, source, line, f"{reason} for {url}")
    print(f"Checked {local} local references and {len(remote) if external else 0} external URLs. "
          f"{failures} errors, {warnings} warnings.")
    return failures


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--external", action="store_true", help="Also check external URLs")
    raise SystemExit(1 if check(ROOT, parser.parse_args().external) else 0)
