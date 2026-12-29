# Wonwoo Kang’s website

The [site](https://wonwoo123.github.io/) is static. Run `python3 scripts/preview.py` from the repository root and open [the local preview](http://127.0.0.1:8341/). Like GitHub Pages, the preview serves the same file at both `/research` and `/research.html`. Use the shorter form for internal page links.

## Checks

```sh
python3 scripts/check_links.py
python3 scripts/check_links.py --external
```

**Check site links** runs local checks on pull requests and pushes to `main`. On Tuesdays at 05:23 UTC and on manual runs, it also checks external URLs. Open the Actions run for file and line numbers. Missing files, unknown anchors and confirmed HTTP 404 or 410 responses fail the check. Timeouts, rate limits and blocked requests appear as warnings for manual review.

Run the full offline test suite with Python 3.9+ and `requests` installed in a virtual environment.

```sh
python3 -m pip install requests
python3 -m unittest discover -s tests -v
```

## Publications

**Sync Zotero Publications** runs on Sundays at 00:00 UTC or manually on `main`. It reads the Actions secrets `ZOTERO_USER_ID`, `ZOTERO_COLLECTION_ID` and `ZOTERO_API_KEY`. It validates the collection and commits only a changed `research.html` after the checks pass.

- Edit the overview and layout in `research.html`. Keep the three pairs of `zotero-sync-` comments intact. The script replaces their contents with the structured metadata, published papers and preprints.
- Edit publication details in Zotero. Maintain coauthor links, related proceedings and permanent paper IDs in `update_publications.py`. A section in `talks.html` with the same ID supplies talk counts and resources.
- If a paper disappears, the sync stops. Check the collection first. When a preprint becomes a journal article, keep its arXiv ID in Zotero’s Extra field or map its journal DOI in `JOURNAL_DOIS` to preserve its link.

GitHub [skips branch-based Pages builds for commits pushed with the workflow token](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-from-a-branch). To publish a Zotero-only update immediately, run **Deploy Static Content to Pages (manual)** on `main`, or let the next normal publish include it.

## Sharing previews

Each page has its own title, description and 1200 × 630 PNG in `Images/`. To refresh the artwork after a branding change, run `node scripts/render_previews.cjs` with Playwright, Chrome and a Korean font installed. Review and commit the PNGs. The site serves them directly.
