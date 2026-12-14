"""Publish the Research list as JSON-LD from the same records as the visible papers."""

import json
import re
from textwrap import indent


SITE = "https://wonwoo123.github.io/"
RESEARCH = SITE + "research.html"


def author(name):
    person = {"@type": "Person", "name": name}
    if name.casefold() == "wonwoo kang":
        person["@id"] = SITE + "#wonwoo-kang"
    return person


def article(paper, dates):
    data = paper["data"]
    identifier = paper["identifier"]
    preprint = paper["is_preprint"]
    # Present inline variables such as $q$ as plain text in search results.
    title = re.sub(r"\$([a-zA-Z])\$", r"\1", data["title"])
    url = RESEARCH + "#" + paper["fragment"]
    result = {
        "@type": "ScholarlyArticle",
        "@id": url,
        "name": title,
        "url": url,
        "author": [author(name) for name in paper["authors"]],
        "creativeWorkStatus": "Preprint" if preprint else "Published",
    }
    if paper["area"] != "Other":
        result["keywords"] = paper["area"]
    # A journal record retains its publication year even if it has an older preprint.
    published = dates[identifier] if preprint and identifier else paper["year"]
    if published:
        result["datePublished"] = published
    if paper["doi"]:
        result["identifier"] = "doi:" + paper["doi"]
    if paper["title_link"]:
        result["sameAs"] = paper["title_link"]
    if preprint and identifier:
        result["encoding"] = {
            "@type": "MediaObject",
            "encodingFormat": "application/pdf",
            "contentUrl": "https://arxiv.org/pdf/" + identifier,
        }
    if not preprint and data.get("publicationTitle"):
        journal = {"@type": "Periodical", "name": data["publicationTitle"]}
        result["isPartOf"] = journal
        if data.get("volume"):
            result["isPartOf"] = {
                "@type": "PublicationVolume",
                "volumeNumber": data["volume"],
                "isPartOf": journal,
            }
        if data.get("pages"):
            result["pagination"] = data["pages"]
    return result


def publication_json(items, dates):
    entries = [
        {"@type": "ListItem", "position": position, "item": article(paper, dates)}
        for position, paper in enumerate(items, start=1)
    ]
    page = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": "Research and Publications | Wonwoo Kang",
        "url": RESEARCH,
        "isPartOf": {"@id": SITE + "#website"},
        "mainEntity": {
            "@type": "ItemList",
            "numberOfItems": len(entries),
            "itemListElement": entries,
        },
    }
    # HTML parsers recognize </script> even inside a quoted JSON value.
    payload = json.dumps(page, ensure_ascii=False, indent=2).replace("<", "\\u003c")
    return indent(f'<script type="application/ld+json">\n{payload}\n</script>', "    ")
