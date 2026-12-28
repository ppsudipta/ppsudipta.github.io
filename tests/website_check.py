"""Dependency-free checks for the portfolio's published HTML and local resources."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote
import json
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://ppsudipta.github.io"
PAGES = [ROOT / "index.html", ROOT / "credentials.html", ROOT / "http-release-gate.html", *sorted((ROOT / "notes").glob("*.html"))]
errors = []


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path = path
        self.ids = []
        self.refs = []
        self.meta = {}
        self.canonical = []
        self.h1 = 0
        self.title = 0
        self.schema = []
        self.in_schema = False
        self.parts = []
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.append(attrs["id"])
        if tag == "h1":
            self.h1 += 1
        if tag == "title":
            self.title += 1
        if tag == "img" and "alt" not in attrs:
            errors.append(f"{self.path.name}: image missing alt")
        if tag == "link" and "canonical" in attrs.get("rel", "").split():
            self.canonical.append(attrs.get("href"))
        if tag == "meta":
            self.meta[attrs.get("name") or attrs.get("property")] = attrs.get("content")
        if tag == "script" and attrs.get("type") == "application/ld+json":
            self.in_schema = True
            self.parts = []
        for key in ("href", "src"):
            if attrs.get(key):
                self.refs.append(attrs[key])

    def handle_data(self, data):
        if self.in_schema:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self.in_schema:
            self.schema.append("".join(self.parts))
            self.in_schema = False


parsed = {path: Page(path) for path in PAGES}
sitemap = {node.text for node in ET.parse(ROOT / "sitemap.xml").findall(".//{*}loc")}
expected = set()
for path, page in parsed.items():
    relative = path.relative_to(ROOT).as_posix()
    canonical = ORIGIN + ("/" if path.name == "index.html" and path.parent == ROOT else "/" + relative)
    expected.add(canonical)
    for duplicate, count in Counter(page.ids).items():
        if count > 1:
            errors.append(f"{relative}: duplicate id {duplicate}")
    if page.h1 != 1 or page.title != 1:
        errors.append(f"{relative}: expected exactly one h1 and title")
    if page.canonical != [canonical]:
        errors.append(f"{relative}: canonical mismatch")
    for field in ("description", "viewport", "og:title", "og:description", "og:image", "og:url", "twitter:card", "twitter:title", "twitter:description", "twitter:image", "robots"):
        if not page.meta.get(field):
            errors.append(f"{relative}: missing {field}")
    if page.meta.get("og:url") != canonical:
        errors.append(f"{relative}: Open Graph URL mismatch")
    if "noindex" in page.meta.get("robots", "").lower():
        errors.append(f"{relative}: indexable page marked noindex")
    if not page.schema:
        errors.append(f"{relative}: no structured data")
    for value in page.schema:
        try:
            json.loads(value)
        except json.JSONDecodeError:
            errors.append(f"{relative}: invalid structured data JSON")
    for ref in [*page.refs, page.meta.get("og:image", "")]:
        url = urlsplit(ref)
        if url.scheme and url.netloc != "ppsudipta.github.io":
            continue
        if url.netloc and url.netloc != "ppsudipta.github.io":
            continue
        resource = unquote(url.path)
        if not resource:
            target = path
        elif resource.startswith("/"):
            target = ROOT / resource.lstrip("/")
        else:
            target = path.parent / resource
        target = target.resolve()
        if target.is_dir():
            target /= "index.html"
        if not target.is_file():
            errors.append(f"{relative}: missing local target {ref}")
        elif url.fragment and target in parsed and unquote(url.fragment) not in parsed[target].ids:
            errors.append(f"{relative}: missing anchor {ref}")

if expected != sitemap:
    errors.append(f"Sitemap mismatch: expected {sorted(expected)}, found {sorted(sitemap)}")
if "Sitemap: " + ORIGIN + "/sitemap.xml" not in (ROOT / "robots.txt").read_text():
    errors.append("robots.txt has no canonical sitemap")
if not (ROOT / "assets/Sudipta_Patra_DevOps_Engineer_CV.pdf").read_bytes().startswith(b"%PDF-"):
    errors.append("Public CV is not a PDF")
if not (ROOT / "assets/social-preview.png").read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
    errors.append("Share preview is not a PNG")
if errors:
    raise SystemExit("\n".join(errors))
print(f"PASS: {len(PAGES)} canonical pages; metadata, structured data, local references, anchors, image alt attributes, sitemap, and recruiter assets.")
