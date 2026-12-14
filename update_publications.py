import os
import re
import time
import xml.etree.ElementTree as ET
from datetime import date
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

import requests

from publication_metadata import publication_json

# --- YOUR CO-AUTHOR ROLODEX ---
# Add your co-authors and their website links here.
# Make sure to spell their names exactly as they appear in Zotero!
COAUTHOR_LINKS = {
    "Kyeongjun Lee": "https://sites.google.com/view/kjlee",
    "Eunsung Lim": "https://sites.google.com/view/eunsung",
    "Esther Banaian": "https://sites.google.com/view/esther-banaian/home",
    "Elizabeth Kelley": "https://sites.google.com/view/elizabeth-kelley/home",
    "Ezgi Kantarcı Oğuz":"https://sites.google.com/view/ezgikantarcioguz/main-page",
    "Emine Yıldırım":"https://emine-yildirim.github.io/",
    "Heehyun Park": "https://sites.google.com/view/heehyunpark/home",
    "Inkee Jung" : "https://inkeej.github.io/",
    "Yucong Lei": "https://www.linkedin.com/in/yucong-lei-508a9b421",
    "Jinu Jeong": "https://jinujeong.com/",
    "Seongyoon Kim": "https://www.linkedin.com/in/seongyoon--kim/",
    "Sungwoo Nam": "https://www.linkedin.com/in/sungwoo-nam-a69551141/",
    "Jungsoo Park": "https://www.linkedin.com/in/jungsoo-ben-park-06a831270/",
    # "Another Author": "https://their-website.com",
}

# Match proceedings by arXiv ID so changes to titles or publication status are safe.
RELATED_PROCEEDINGS = {
    "2409.04957": (
        '<a href="https://www.mat.univie.ac.at/~slc/wpapers/FPSAC2024/81.html" '
        'target="_blank" rel="noopener noreferrer">FPSAC 2024</a> · '
        '<a href="https://www.mat.univie.ac.at/~slc/wpapers/FPSAC2024/81.pdf" '
        'target="_blank" rel="noopener noreferrer" aria-label="FPSAC 2024 paper (PDF)">PDF</a>'
    ),
    "2405.13302": "COMPLEX NETWORKS 2026 (to appear)",
}

# arXiv ID -> (research area, permanent URL fragment).
# A matching section in talks.html is optional.
PAPERS = {
    "2508.04396": ("Cluster Algebras", "unimodality"),
    "2405.13302": ("Network Science", "transport-free-bounds"),
    "2612.08006": ("Finance", "neural-ode-price-surges"),
    "2512.05463": ("TDA", "persistent-laplacians"),
    "2606.21923": ("Cluster Algebras", "higher-q-continued-fractions"),
    "2605.04982": ("Cluster Algebras", "punctured-orbifolds"),
    "2409.04957": ("Cluster Algebras", "punctured-surfaces"),
}
JOURNAL_DOIS = {"10.1016/j.ejc.2026.104392": "2508.04396"}
AREA_TAGS = {area.casefold(): area for area, _ in PAPERS.values()}
AREA_TAGS["topological data analysis"] = "TDA"

# Verified v1 submission dates. The identifier month can differ from the
# submission month, and Zotero's date can reflect a much later revision.
FIRST_SUBMISSIONS = {
    "2612.08006": "2026-09-05",
    "2606.21923": "2026-06-20",
    "2605.04982": "2026-05-06",
    "2512.05463": "2025-12-05",
    "2409.04957": "2024-09-08",
    "2405.13302": "2024-05-22",
}


def paper_identifier(arxiv_num, doi, url):
    if arxiv_num:
        return arxiv_num
    match = re.search(
        r'(?:10\.48550/arxiv\.|arxiv\.org/(?:abs|pdf)/)(\d{4}\.\d{4,5})(?:v\d+)?\b',
        f'{doi} {url}', re.I
    )
    return match.group(1) if match else JOURNAL_DOIS.get(doi.lower())


def default_fragment(identifier, doi, key):
    """Keep new paper links independent of title edits and list position."""
    if identifier:
        return f"arxiv-{identifier}"
    if doi:
        return "doi-" + re.sub(r"[^a-z0-9]+", "-", doi.lower()).strip("-")
    return f"zotero-{key}" if key else ""


def fetch_items():
    """Fetch one complete collection, advancing the offset on the same host."""
    for name in ("ZOTERO_USER_ID", "ZOTERO_COLLECTION_ID", "ZOTERO_API_KEY"):
        if not os.environ.get(name, "").strip():
            raise ValueError(f"Missing {name}")
    user, collection = os.environ["ZOTERO_USER_ID"], os.environ["ZOTERO_COLLECTION_ID"]
    url = f"https://api.zotero.org/users/{user}/collections/{collection}/items"
    headers = {"Zotero-API-Key": os.environ["ZOTERO_API_KEY"], "Zotero-API-Version": "3"}
    items = []
    while True:
        params = {
            "format": "json", "direction": "desc", "sort": "date", "include": "data,bibtex",
            "start": len(items), "limit": 100,
        }
        response = requests.get(url, headers=headers, params=params, timeout=30, allow_redirects=False)
        if response.status_code != 200:
            raise RuntimeError(f"Zotero returned HTTP {response.status_code}")
        page = response.json()
        if not isinstance(page, list) or not page:
            raise ValueError("Empty or invalid Zotero page")
        count = int(response.headers.get("Total-Results", "-1"))
        version = response.headers.get("Last-Modified-Version")
        if not items:
            expected = count, version
        if not version or (count, version) != expected or len(items) + len(page) > count:
            raise ValueError("Missing or inconsistent Zotero collection size or version")
        items.extend(page)
        if len(items) == count:
            return items
        if "Backoff" in response.headers:
            time.sleep(int(response.headers["Backoff"]))


def submission_dates(identifiers):
    """Look up new preprints in one request. Atom 'published' is the v1 date."""
    dates = FIRST_SUBMISSIONS.copy()
    missing = sorted(set(identifiers) - dates.keys())
    if not missing:
        return dates

    response = requests.get(
        "https://export.arxiv.org/api/query",
        params={"id_list": ",".join(missing), "max_results": len(missing)},
        timeout=20,
    )
    response.raise_for_status()
    for entry in ET.fromstring(response.content).findall("{*}entry"):
        identifier = paper_identifier("", "", entry.findtext("{*}id", ""))
        if identifier in missing:
            submitted = entry.findtext("{*}published", "")[:10]
            dates[identifier] = date.fromisoformat(submitted).isoformat()
    # Stop the sync before publishing incorrect years on an incomplete feed.
    unresolved = set(missing) - dates.keys()
    if unresolved:
        raise ValueError(f"Missing arXiv submission dates for {sorted(unresolved)}")
    return dates


class TalkIndex(HTMLParser):
    """Read counts and resources from Talks instead of duplicating them here."""
    def __init__(self):
        super().__init__()
        self.sections = {}
        self.current = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "section" and "id" in attrs:
            self.current = {"count": 0, "links": []}
            self.sections[attrs["id"]] = self.current
        if self.current is None:
            return
        if tag == "time":
            self.current["count"] += 1
        if tag == "a" and attrs.get("class") in ("notes", "recording"):
            label = "Notes" if attrs["class"] == "notes" else "YouTube"
            self.current["links"].append((label, attrs["href"]))

    def handle_endtag(self, tag):
        if tag == "section":
            self.current = None


# Helper function to cleanly strip any field from a BibTeX string
def strip_bibtex_field(bibtex_str, field_name):
    match = re.search(r"^\s*" + field_name + r"\s*=\s*\{", bibtex_str, re.MULTILINE | re.IGNORECASE)
    if not match:
        return bibtex_str
    start = match.start()
    brace_start = bibtex_str.find('{', start)
    brace_count = 0
    end = -1
    for i in range(brace_start, len(bibtex_str)):
        if bibtex_str[i] == '{':
            brace_count += 1
        elif bibtex_str[i] == '}':
            brace_count -= 1
            if brace_count == 0:
                end = i
                break
    if end != -1:
        if end + 1 < len(bibtex_str) and bibtex_str[end+1] == ',':
            end += 1
        if end + 1 < len(bibtex_str) and bibtex_str[end+1] == '\n':
            end += 1
        return bibtex_str[:start] + bibtex_str[end+1:]
    return bibtex_str


def prepare_paper(item, index):
    """Classify a Zotero item once for both the visible list and the metadata."""
    if not isinstance(item, dict) or not isinstance(item.get("data"), dict):
        raise ValueError(f"Malformed Zotero item at index {index}")
    data = item["data"]
    item_type = data.get("itemType")
    if item_type in ("attachment", "annotation", "note"):
        return None
    if not item_type or not data.get("title", "").strip() or not item.get("bibtex", "").strip():
        raise ValueError(f"Missing item type, title or BibTeX at index {index}")
    authors = []
    for creator in data.get("creators", []):
        if creator.get("creatorType") != "author":
            continue
        name = creator.get("name") or " ".join(
            creator.get(part, "").strip() for part in ("firstName", "lastName")
        )
        if not name.strip():
            raise ValueError(f"Missing author name at index {index}")
        authors.append(name.strip())
    if not authors:
        raise ValueError(f"Missing paper authors at index {index}")

    extra = re.search(r"arXiv:\s*(\d{4}\.\d{4,5})(?:v\d+)?\b", data.get("extra", ""), re.I)
    arxiv_num = extra.group(1) if extra else ""
    doi = data.get("DOI", "").strip()
    url = data.get("url", "").strip()
    identifier = paper_identifier(arxiv_num, doi, url)
    area, fragment = PAPERS.get(identifier, (None, None))
    if not area:
        tags = (t["tag"].strip().casefold() for t in data.get("tags", []))
        area = next((AREA_TAGS[t] for t in tags if t in AREA_TAGS), "Other")
    if not fragment:
        fragment = default_fragment(identifier, doi, item.get("key") or data.get("key"))
    if not fragment or not re.fullmatch(r"[\w.-]+", fragment):
        raise ValueError(f"Missing or invalid permanent ID at index {index}")

    title_link = f"https://doi.org/{doi}" if doi else url
    if title_link:
        parsed = urlsplit(title_link)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            raise ValueError(f"Invalid paper link for {fragment}")

    journal = data.get("publicationTitle", "").strip().lower()
    is_preprint = item_type == "preprint" or not journal or "preprint" in journal or "arxiv" in journal
    year = re.search(r"\b(?:19|20)\d{2}\b", data.get("date", ""))
    if not year and not (is_preprint and identifier):
        raise ValueError(f"Missing publication year for {fragment}")
    return {
        "data": data, "authors": authors, "bibtex": item["bibtex"], "panel_id": f"paper_zotero_{index}",
        "identifier": identifier, "arxiv_num": identifier if is_preprint else arxiv_num,
        "doi": doi, "area": area, "fragment": fragment, "title_link": title_link,
        "is_preprint": is_preprint, "year": year.group() if year else "",
    }


def coauthors(authors):
    names = []
    for name in authors:
        if name.casefold() == "wonwoo kang":
            continue
        label = escape(name, quote=False)
        if name in COAUTHOR_LINKS:
            label = f'<a href="{escape(COAUTHOR_LINKS[name])}" target="_blank" rel="noopener noreferrer">{label}</a>'
        names.append(label)
    if not names:
        return ""
    if len(names) <= 2:
        return f"(with {' and '.join(names)})"
    return f"(with {', '.join(names[:-1])}, and {names[-1]})"


def render_paper(paper, talks):
    data = paper["data"]
    paper_id = paper["panel_id"]
    identifier, arxiv_num = paper["identifier"], paper["arxiv_num"]
    area, fragment = paper["area"], paper["fragment"]
    is_preprint = paper["is_preprint"]
    title = escape(data["title"], quote=False)
    authors_str = coauthors(paper["authors"])
    abstract = escape(data.get("abstractNote", ""), quote=False)
    abstract = re.sub(r'\\(?:emph|textit)\{([^}]+)\}', r'<em>\1</em>', abstract)
    abstract = re.sub(r'\\textbf\{([^}]+)\}', r'<strong>\1</strong>', abstract)

    clean_bibtex = paper["bibtex"]
    for field in ("abstract", "file", "copyright", "note", "keywords"):
        clean_bibtex = strip_bibtex_field(clean_bibtex, field)
    clean_bibtex = escape(clean_bibtex, quote=False)

    journal_info = ""
    if not is_preprint:
        journal_info = data["publicationTitle"].strip()
        if data.get("volume"):
            journal_info += ", " + data["volume"]
            if data.get("issue"):
                journal_info += f"({data['issue']})"
        if data.get("pages"):
            journal_info += ", " + data["pages"]
        journal_info = escape(journal_info, quote=False)

    title_link = escape(paper["title_link"])
    if title_link:
        title = f'<a href="{title_link}" target="_blank" rel="noopener noreferrer">{title}</a>'

    anchor = escape(fragment)
    item = [
        f'<li id="{anchor}" data-area="{area}">',
        f'    <span class="paper-year">{paper["year"]}</span>',
        '    <div>',
        f'        <h3>{title}</h3>',
    ]
    if authors_str:
        item.append(f'        <p class="authors">{authors_str}</p>')
    if journal_info:
        item.append(f'        <p class="journal">{journal_info}.</p>')

    actions = []
    if arxiv_num:
        actions.append('<div class="paper-files">')
        actions.append(f'    <span>arXiv: <a href="https://arxiv.org/abs/{arxiv_num}" target="_blank" rel="noopener noreferrer">{arxiv_num}</a></span>')
        if is_preprint:
            actions.append(
                f'    <a class="paper-pdf" href="https://arxiv.org/pdf/{arxiv_num}" target="_blank" '
                f'rel="noopener noreferrer" aria-label="PDF of arXiv paper {arxiv_num}">PDF</a>'
            )
        actions.append('</div>')
    if abstract:
        actions.append(f'<a href="javascript:toggleAbstract(\'{paper_id}\')" aria-controls="{paper_id}" aria-expanded="false">Abstract</a>')
    if clean_bibtex:
        actions.append(f'<a href="javascript:toggleBibtex(\'bibtex_{paper_id}\')" aria-controls="bibtex_{paper_id}" aria-expanded="false">BibTeX</a>')
    if actions:
        item.append('        <div class="paper-actions">')
        item.extend(f'            {action}' for action in actions)
        item.append('        </div>')

    if identifier in RELATED_PROCEEDINGS:
        item.append(
            '        <p class="proceedings"><span aria-hidden="true">↳</span> '
            f'Related proceedings <span class="venue">{RELATED_PROCEEDINGS[identifier]}</span></p>'
        )

    talk = talks.sections.get(fragment)
    if talk:
        count = talk["count"]
        heading = "Related talk" if count == 1 else "Related talks"
        label = "presentation" if count == 1 else "presentations"
        links = [f'<a href="talks.html#{fragment}">{count} {label}</a>']
        links.extend(
            f'<a href="{escape(url)}" target="_blank" rel="noopener noreferrer">{name}</a>'
            for name, url in talk["links"]
        )
        item.append(
            '        <p class="related-talks"><span aria-hidden="true">↳</span> '
            f'{heading} <span class="venue">{" · ".join(links)}</span></p>'
        )

    if abstract:
        item.append(f'        <p id="{paper_id}" hidden><b>Abstract:</b> {abstract}</p>')
    if clean_bibtex:
        item.append(f'        <pre id="bibtex_{paper_id}" hidden><code>{clean_bibtex.strip()}</code></pre>')
    item.extend(['    </div>', '</li>'])
    return "\n".join(f"                {line}" for line in item)


def build_page(original, items, talks):
    """Replace only the three marked regions, preserving all hand-written content."""
    markers = list(re.finditer(r"(?m)^[ \t]*<!-- (/?)zotero-sync-([\w-]+) -->[ \t]*$", original))
    sections = ("metadata", "published", "preprints")
    if [m.groups() for m in markers] != [(prefix, name) for name in sections for prefix in ("", "/")]:
        raise ValueError("Missing, duplicate or misordered Zotero section markers")

    published, preprints = [], []
    fragments = set()
    for index, item in enumerate(items):
        paper = prepare_paper(item, index)
        if paper is None:
            continue
        fragment = paper["fragment"]
        if fragment in fragments:
            raise ValueError(f"Duplicate paper ID: {fragment}")
        fragments.add(fragment)
        (preprints if paper["is_preprint"] else published).append(paper)

    if not fragments:
        raise ValueError("No papers found in Zotero collection")
    previous = set(re.findall(r'<li id="([^"]+)" data-area=', original))
    if previous - fragments:
        raise ValueError(f"Sync would remove existing paper IDs: {sorted(previous - fragments)}")

    dates = submission_dates(p["identifier"] for p in preprints if p["identifier"])
    preprints.sort(key=lambda p: dates.get(p["identifier"], p["year"]), reverse=True)
    for paper in preprints:
        if paper["identifier"]:
            paper["year"] = dates[paper["identifier"]][:4]

    talk_index = TalkIndex()
    talk_index.feed(talks)
    blocks = [
        publication_json(published + preprints, dates),
        "\n".join(render_paper(p, talk_index) for p in published),
        "\n".join(render_paper(p, talk_index) for p in preprints),
    ]
    parts = []
    cursor = 0
    for start, end, block in zip(markers[::2], markers[1::2], blocks):
        parts.extend((original[cursor:start.end()], "\n", block, "\n"))
        cursor = end.start()
    return "".join(parts) + original[cursor:]


def sync():
    path = Path("research.html")
    original = path.read_text(encoding="utf-8")
    page = build_page(original, fetch_items(), Path("talks.html").read_text(encoding="utf-8"))
    if page == original:
        print("Research page is up to date.")
        return
    # Stage on the same filesystem. Even an interrupted write leaves the live file intact.
    with TemporaryDirectory(dir=path.parent) as tmp:
        staged = Path(tmp) / path.name
        staged.write_text(page, encoding="utf-8")
        if path.read_text(encoding="utf-8") != original:
            raise RuntimeError("Research page changed during sync")
        staged.replace(path)
    print("Updated the Research page.")


if __name__ == "__main__":
    sync()
