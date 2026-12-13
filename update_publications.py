import os
import re
from html import escape
from html.parser import HTMLParser

import requests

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

# arXiv ID -> (research area, matching section ID in talks.html).
# Unclassified papers remain available under All and Other.
PAPERS = {
    "2508.04396": ("Cluster Algebras", "unimodality"),
    "2405.13302": ("Network Science", "transport-free-bounds"),
    "2612.08006": ("Finance", None),
    "2512.05463": ("TDA", None),
    "2606.21923": ("Cluster Algebras", None),
    "2605.04982": ("Cluster Algebras", "punctured-orbifolds"),
    "2409.04957": ("Cluster Algebras", "punctured-surfaces"),
}
JOURNAL_DOIS = {"10.1016/j.ejc.2026.104392": "2508.04396"}
AREA_TAGS = {area.casefold(): area for area, _ in PAPERS.values()}
AREA_TAGS["topological data analysis"] = "TDA"


def paper_identifier(arxiv_num, doi, url):
    if arxiv_num:
        return arxiv_num
    match = re.search(
        r'(?:10\.48550/arxiv\.|arxiv\.org/(?:abs|pdf)/)(\d{4}\.\d{4,5})(?:v\d+)?\b',
        f'{doi} {url}', re.I
    )
    return match.group(1) if match else JOURNAL_DOIS.get(doi.lower())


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


talks = TalkIndex()
with open("talks.html", encoding="utf-8") as f:
    talks.feed(f.read())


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

ZOTERO_USER_ID = os.environ.get("ZOTERO_USER_ID")
ZOTERO_API_KEY = os.environ.get("ZOTERO_API_KEY")
ZOTERO_COLLECTION_ID = os.environ.get("ZOTERO_COLLECTION_ID")

url = f"https://api.zotero.org/users/{ZOTERO_USER_ID}/collections/{ZOTERO_COLLECTION_ID}/items?format=json&direction=desc&sort=date&include=data,bibtex"
headers = {"Zotero-API-Key": ZOTERO_API_KEY}
response = requests.get(url, headers=headers)
items = response.json()

published_html = ""
preprint_html = ""

for index, item in enumerate(items):
    data = item.get("data", {})
    item_type = data.get("itemType", "")
    
    if item_type == "attachment":
        continue

    title = data.get("title", "")
    abstract = data.get("abstractNote", "")
    
    if abstract:
        abstract = re.sub(r'\\emph\{([^}]+)\}', r'<em>\1</em>', abstract)
        abstract = re.sub(r'\\textit\{([^}]+)\}', r'<em>\1</em>', abstract)
        abstract = re.sub(r'\\textbf\{([^}]+)\}', r'<strong>\1</strong>', abstract)

    paper_id = f"paper_zotero_{index}"
    
    raw_bibtex = item.get("bibtex", "")
    clean_bibtex = strip_bibtex_field(raw_bibtex, "abstract")
    clean_bibtex = strip_bibtex_field(clean_bibtex, "file") 
    clean_bibtex = strip_bibtex_field(clean_bibtex, "copyright") 
    clean_bibtex = strip_bibtex_field(clean_bibtex, "note") 
    clean_bibtex = strip_bibtex_field(clean_bibtex, "keywords") 
    
    creators = data.get("creators", [])
    author_names = []
    for c in creators:
        if c.get("creatorType") == "author":
            name = f"{c.get('firstName', '')} {c.get('lastName', '')}".strip()
            if name.lower() != "wonwoo kang":
                if name in COAUTHOR_LINKS:
                    linked_name = f'<a href="{COAUTHOR_LINKS[name]}" target="_blank" rel="noopener noreferrer">{name}</a>'
                    author_names.append(linked_name)
                else:
                    author_names.append(name)
    
    # --- UPDATED GRAMMAR LOGIC ---
    authors_str = ""
    if author_names:
        if len(author_names) == 1:
            authors_str = f"(with {author_names[0]})"
        elif len(author_names) == 2:
            authors_str = f"(with {author_names[0]} and {author_names[1]})"
        else:
            authors_str = f"(with {', '.join(author_names[:-1])}, and {author_names[-1]})"
    # -----------------------------
    extra_field = data.get("extra", "")
    arxiv_match = re.search(r"arXiv:\s*([\d\.]+)", extra_field, re.IGNORECASE)
    arxiv_num = arxiv_match.group(1) if arxiv_match else ""
    
    pub_title = data.get('publicationTitle', '').strip()
    pub_date = data.get('date', '2026')

    doi = data.get("DOI", "")
    paper_url = data.get("url", "")
    identifier = paper_identifier(arxiv_num, doi, paper_url)
    area, talk_id = PAPERS.get(identifier, (None, None))
    if not area:
        # New papers can be classified with a matching Zotero tag.
        tags = (t["tag"].strip().casefold() for t in data.get("tags", []))
        area = next((AREA_TAGS[t] for t in tags if t in AREA_TAGS), "Other")
    anchor = f' id="{talk_id}"' if talk_id else ""
    
    title_link = ""
    if doi:
        title_link = f"https://doi.org/{doi}"
    elif paper_url:
        title_link = paper_url

    is_preprint = False
    if item_type == 'preprint' or 'preprint' in pub_title.lower() or 'arxiv' in pub_title.lower() or not pub_title:
        is_preprint = True

    # --- NEW: PROPER CITATION BUILDER ---
    # Extract just the 4-digit year from the date (e.g., "07/2026" -> "2026")
    year_match = re.search(r'\b(19|20)\d{2}\b', pub_date)
    year = year_match.group(0) if year_match else pub_date

    journal_info = ""
    if not is_preprint:
        volume = data.get('volume', '')
        issue = data.get('issue', '')
        pages = data.get('pages', '')
        
        journal_info = pub_title if pub_title else "Published"
        
        # Add Volume and Issue (e.g., ", 136(2)")
        if volume:
            journal_info += f", {volume}"
            if issue:
                journal_info += f"({issue})"
                
        # Add Pages (e.g., ", 104392")
        if pages:
            journal_info += f", {pages}"

    if title_link:
        title = f'<a href="{title_link}" target="_blank" rel="noopener noreferrer">{title}</a>'

    item = [
        f'<li{anchor} data-area="{area}">',
        f'    <span class="paper-year">{year}</span>',
        '    <div>',
        f'        <h3>{title}</h3>',
    ]
    if authors_str:
        item.append(f'        <p class="authors">{authors_str}</p>')
    if journal_info:
        item.append(f'        <p class="journal">{journal_info}.</p>')

    actions = []
    if arxiv_num:
        actions.append(f'<span>arXiv: <a href="https://arxiv.org/abs/{arxiv_num}" target="_blank" rel="noopener noreferrer">{arxiv_num}</a></span>')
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

    if talk_id:
        talk = talks.sections[talk_id]
        count = talk["count"]
        heading = "Related talk" if count == 1 else "Related talks"
        label = "presentation" if count == 1 else "presentations"
        links = [f'<a href="talks.html#{talk_id}">{count} {label}</a>']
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
    item_html = "".join(f"                {line}\n" for line in item)

    if is_preprint:
        preprint_html += item_html
    else:
        published_html += item_html

with open("research.html", "r", encoding="utf-8") as f:
    file_data = f.read()

for section, content in [("published", published_html), ("preprints", preprint_html)]:
    marker = f"<!-- zotero-sync-{section} -->\n"
    file_data = file_data.replace(marker, marker + content)

with open("research.html", "w", encoding="utf-8") as f:
    f.write(file_data)
