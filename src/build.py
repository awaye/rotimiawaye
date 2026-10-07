#!/usr/bin/env python3
"""Static page builder. No dependencies.

Reads src/layout.html and src/pages/*.html, writes the finished pages into the
repo root (index.html, human-ai/index.html, ...). The output is committed, so
Netlify needs no build step. Run `python3 src/build.py` after editing anything
in src/.

Page source format:

    title: Page title
    description: One sentence for search results and link previews
    path: optional/output/path   (defaults to the file name, "index" = home)
    class: optional body class
    ---
    <html body fragment>
"""
import hashlib
import html
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
SITE = "https://rotimiawaye.com"

NAV = [
    ("Human + AI", "human-ai"),
    ("Governance", "governance"),
    ("Faith + Leadership", "faith-leadership"),
    ("Work", "work"),
    ("About", "about"),
]
CTA = ("Let's Talk", "lets-talk")


def file_hash(name):
    return hashlib.sha1((ROOT / name).read_bytes()).hexdigest()[:8]


def parse(text):
    head, _, body = text.partition("\n---\n")
    meta = {}
    for line in head.splitlines():
        if ":" in line:
            k, _, v = line.partition(":")
            meta[k.strip()] = v.strip()
    return meta, body.strip() + "\n"


def nav_html(current):
    def link(label, path, cls=""):
        cur = ' aria-current="page"' if current == path else ""
        c = f' class="{cls}"' if cls else ""
        return f'<a{c} href="/{path}/"{cur}>{html.escape(label)}</a>'

    items = [link(l, p) for l, p in NAV]
    items.append(link(CTA[0], CTA[1], "btn btn-spark"))
    return "\n        ".join(items)


def footer_nav():
    items = [f'<li><a href="/{p}/">{html.escape(l)}</a></li>' for l, p in NAV + [CTA]]
    return "\n          ".join(items)


def main():
    layout = (SRC / "layout.html").read_text()
    css_v, js_v = file_hash("styles.css"), file_hash("script.js")
    built = []
    for page in sorted((SRC / "pages").glob("*.html")):
        meta, body = parse(page.read_text())
        path = meta.get("path") or page.stem
        out = ROOT / "index.html" if path == "index" else ROOT / path / "index.html"
        top = "" if path == "index" else path.split("/")[0]
        url = SITE + ("/" if path == "index" else f"/{path}/")
        title = meta["title"] if path == "index" else f'{meta["title"]} | Rotimi Awaye'
        values = {
            "title": html.escape(title),
            "description": html.escape(meta.get("description", "")),
            "url": url,
            "body_class": meta.get("class", ""),
            "nav": nav_html(top),
            "footer_nav": footer_nav(),
            "body": body,
            "css_v": css_v,
            "js_v": js_v,
        }
        text = layout
        for k, v in values.items():
            text = text.replace("{{" + k + "}}", v)
        if "{{" in text:
            sys.exit(f"Unreplaced placeholder in {page.name}")
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text)
        built.append(str(out.relative_to(ROOT)))
    print("Built:", ", ".join(built))


if __name__ == "__main__":
    main()
