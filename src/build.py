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
import re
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


# Organisations shown as logos. Resolution order for each one:
#   1. a logo file supplied by the client: assets/logos/<slug>.svg (or .png/.webp/.jpg)
#   2. an open-licence brand mark: assets/logos/simple/<slug>.svg
#   3. an initials tile (or a plain wordmark for press), until a real logo is added
# To upgrade a tile to a real logo, drop the file into assets/logos/ and rebuild.
LOGOS = {
    "kini-ai": "Kini AI",
    "perplexity": "Perplexity",
    "google": "Google",
    "notebooklm": "NotebookLM",
    "techcabal": "TechCabal",
    "landmark-africa": "Landmark Africa",
    "dubas-pharmacy": "Dubas Pharmacy",
    "main-mat": "Main-Mat",
    "ade-bantu": "Ade Bantu",
    "gktm": "GKTM",
    "growthhub": "GrowthHub",
    "eco-freak": "ECO Freak Movement",
    "lagos-state": "Lagos State Government",
    "ai-in-nigeria": "AI in Nigeria",
    "ai-fellowship": "The AI Fellowship",
    "oxford-said": "Oxford Saïd Business School",
    "smart-africa": "Smart Africa Digital Academy",
    "one-million-teachers": "1 Million Teachers",
    "bluedot": "BlueDot Impact",
    "esan": "ESAN",
    "guardian-ng": "The Guardian Nigeria",
    "the-nation": "The Nation",
    "globe-newsprint": "Globe Newsprint",
    "mirror-ng": "The Mirror NG",
    "conscience-ng": "The Conscience NG",
}
# Optical size adjustments for logos that look small next to others at the same height.
LOGO_SCALE = {"guardian-ng": 1.3}
INITIALS = {"kini-ai": "KA", "oxford-said": "OX", "lagos-state": "LS", "ai-in-nigeria": "AN",
            "ai-fellowship": "AF", "one-million-teachers": "1M", "smart-africa": "SA", "eco-freak": "EF",
            "ade-bantu": "AB", "main-mat": "MM", "landmark-africa": "LA", "dubas-pharmacy": "DP",
            "techcabal": "TC", "gktm": "GK", "growthhub": "GH", "esan": "ES", "bluedot": "BD"}


def initials(slug, name):
    if slug in INITIALS:
        return INITIALS[slug]
    words = [w for w in re.split(r"[\s-]+", name) if w and w.lower() not in {"the", "of", "and"}]
    return ("".join(w[0] for w in words[:2]) or name[:2]).upper()


def icon_svg(name):
    path = ROOT / "assets" / "icons" / f"{name}.svg"
    if not path.exists():
        sys.exit(f"Unknown icon: {name}")
    svg = path.read_text()
    svg = re.sub(r"<!--.*?-->", "", svg, flags=re.S)
    def clean_root(m):
        tag = re.sub(r'\s(class|width|height)="[^"]*"', "", m.group(0))
        return tag.replace("<svg", '<svg class="icon" aria-hidden="true" focusable="false"', 1)
    svg = re.sub(r"<svg\b[^>]*>", clean_root, svg, count=1)
    return re.sub(r"\s+", " ", svg).strip()


def logo_html(slug, style=""):
    if slug not in LOGOS:
        sys.exit(f"Unknown logo: {slug}")
    name = html.escape(LOGOS[slug])
    for ext in ("svg", "png", "webp", "jpg"):
        if (ROOT / "assets" / "logos" / f"{slug}.{ext}").exists():
            scale = LOGO_SCALE.get(slug)
            style_attr = f' style="--s:{scale}"' if scale else ""
            return (f'<img class="logo-img" src="/assets/logos/{slug}.{ext}" alt="{name}"{style_attr} '
                    f'height="36" loading="lazy">')
    simple = ROOT / "assets" / "logos" / "simple" / f"{slug}.svg"
    if simple.exists():
        svg = re.sub(r"<title>.*?</title>", "", simple.read_text())
        svg = svg.replace("<svg", f'<svg class="logo-svg" aria-label="{name}"', 1).replace(' role="img"', ' role="img"')
        return svg.strip()
    if style == "word":
        return f'<span class="logo-word">{name}</span>'
    return (f'<span class="logo-mono" aria-hidden="true">{html.escape(initials(slug, LOGOS[slug]))}</span>'
            f'<span class="logo-name">{name}</span>')


def render_tokens(text):
    text = re.sub(r"\{\{icon:([a-z0-9-]+)\}\}", lambda m: icon_svg(m.group(1)), text)
    text = re.sub(r"\{\{logo:([a-z0-9-]+)(?::(word))?\}\}", lambda m: logo_html(m.group(1), m.group(2) or ""), text)
    return text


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
            "body": render_tokens(body),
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
