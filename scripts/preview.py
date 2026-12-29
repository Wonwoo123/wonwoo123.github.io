"""Preview the site locally with GitHub Pages-style extensionless URLs."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class PreviewHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        local = super().translate_path(path)
        page = Path(local + ".html")
        if page.is_file() and not Path(local).exists():
            return str(page)
        return local


if __name__ == "__main__":
    handler = partial(PreviewHandler, directory=Path(__file__).resolve().parents[1])
    with ThreadingHTTPServer(("127.0.0.1", 8341), handler) as server:
        print("Preview at http://127.0.0.1:8341/")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
