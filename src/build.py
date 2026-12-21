#!/usr/bin/env python3
"""Static site builder.

    pip install -r requirements.txt
    python3 src/build.py

Reads everything the client can edit (content/*.yml, content/pages/*.yml,
content/blog/*.md) and the templates in templates/, and writes the finished
site into dist/. Netlify runs this on every deploy, so a change saved in the
CMS goes live without anyone touching code.

Compatible with Python 3.8+.
"""
import datetime as dt
import hashlib
import html as htmllib
import json
import pathlib
import re
import shutil
import sys
from xml.sax.saxutils import escape as xml_escape
try:
    from zoneinfo import ZoneInfo
except ImportError:
    ZoneInfo = None

import jinja2
import markdown as md_lib
import yaml
from markupsafe import Markup
from PIL import Image

import og as og_gen

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
TEMPLATES = ROOT / "templates"
DIST = ROOT / "dist"

# Main navigation (the structure the client settled on). Labels are fixed here;
# page text is edited in the CMS.
NAV = [
    ("Governance", "governance"),
    ("Education", "education"),
    ("Radar", "radar"),
    ("About", "about"),
]
CTA_PATH = "lets-talk"
CATEGORIES = {
    "governance": "Governance",
    "education": "Education",
}

# Pages whose text and images can be edited directly on the page (see assets/edit/edit.js).
# Where the on-page editor saves to (must match src/cms_config.py).
EDIT_REPO = "awaye/rotimiawaye"
EDIT_BRANCH = "main"
EDITABLE_PAGES = {"home", "about", "before-we-press-play"}

# page content file -> (template, output path). "" is the home page.
PAGES = {
    "home": ("home.html", ""),
    "education": ("education.html", "education"),
    "governance": ("governance.html", "governance"),
    "faith-leadership": ("faith-leadership.html", "faith-leadership"),
    "work": ("work.html", "work"),
    "about": ("about.html", "about"),
    "lets-talk": ("lets-talk.html", "lets-talk"),
    "thanks": ("thanks.html", "lets-talk/thanks"),
    "before-we-press-play": ("before-we-press-play.html", "before-we-press-play"),
    "before-we-press-play-download": ("before-we-press-play-download.html", "before-we-press-play/download"),
    "privacy": ("privacy.html", "privacy"),
    "oropo": ("oropo.html", "oropo"),
    "illusions-of-ai": ("illusions-of-ai.html", "governance/illusions-of-ai"),
    "illusion-of-learning": ("illusion-essay.html", "governance/illusions-of-ai/learning"),
    "illusion-of-connection": ("illusion-essay.html", "governance/illusions-of-ai/connection"),
    "illusion-of-reality": ("illusion-essay.html", "governance/illusions-of-ai/reality"),
    "illusion-of-safety": ("illusion-essay.html", "governance/illusions-of-ai/safety"),
    "governance-guide": ("governance-guide.html", "governance/guide"),
    "radar": ("radar.html", "radar"),
    "radar-briefs": ("radar-briefs.html", "radar/briefs"),
    "radar-videos": ("radar-videos.html", "radar/videos"),
}


def die(msg):
    sys.exit("BUILD ERROR: " + msg)


def load_yaml(path):
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except yaml.YAMLError as exc:
        die("%s is not valid YAML: %s" % (path.relative_to(ROOT), exc))
    return data if data is not None else {}


def find_nulls(obj, where, trail=""):
    """Catch YAML typos (for example an unquoted comma) that silently drop text."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if v is None:
                die("%s: field '%s%s' has no value. Check for an unquoted comma or colon." % (where, trail, k))
            find_nulls(v, where, "%s%s." % (trail, k))
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            find_nulls(v, where, "%s[%d]." % (trail, i))


# ---------- images ----------

IMG_DIR = DIST / "assets" / "_img"
OG_DIR = DIST / "assets" / "_og"
_image_cache = {}


def local_path(web_path):
    return ROOT / web_path.lstrip("/")


def image(web_path, widths=(640, 960)):
    """Resize an uploaded image to the widths needed and return src/srcset/size."""
    key = (web_path, tuple(widths))
    if key in _image_cache:
        return _image_cache[key]
    src = local_path(web_path)
    if not src.exists():
        die("image not found: %s" % web_path)
    if src.suffix.lower() == ".svg":
        # SVGs are used as-is. Read their proportions so the browser can size them (and lazy-load them).
        svg_text = src.read_text(encoding="utf-8", errors="ignore")
        vb = re.search(r'viewBox="\s*[-\d.]+[ ,]+[-\d.]+[ ,]+([\d.]+)[ ,]+([\d.]+)\s*"', svg_text)
        w_attr = re.search(r'<svg[^>]*\swidth="([\d.]+)(?:px)?"', svg_text)
        h_attr = re.search(r'<svg[^>]*\sheight="([\d.]+)(?:px)?"', svg_text)
        if vb:
            width, height = round(float(vb.group(1))), round(float(vb.group(2)))
        elif w_attr and h_attr:
            width, height = round(float(w_attr.group(1))), round(float(h_attr.group(1)))
        else:
            width, height = 100, 100
        res = {"src": web_path, "srcset": "", "width": width, "height": height}
        _image_cache[key] = res
        return res
    im = Image.open(src)
    im.load()
    if im.mode not in ("RGB", "RGBA"):
        im = im.convert("RGBA" if "transparency" in im.info or im.mode in ("LA", "P") else "RGB")
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    stem = re.sub(r"[^a-z0-9]+", "-", src.stem.lower()).strip("-")
    stem = "%s-%s" % (stem, hashlib.sha1(src.read_bytes()).hexdigest()[:8])   # new file name when the source changes
    parts, sizes = [], {}
    for w in sorted(set(widths)):
        w = min(w, im.width)
        h = round(im.height * w / im.width)
        name = "%s-%d.webp" % (stem, w)
        im.resize((w, h), Image.LANCZOS).save(IMG_DIR / name, "WEBP", quality=82, method=6)
        parts.append(("/assets/_img/%s" % name, w))
        sizes[w] = h
    big = parts[-1]
    res = {
        "src": big[0],
        "srcset": ", ".join("%s %dw" % (p, w) for p, w in parts),
        "width": big[1],
        "height": sizes[big[1]],
    }
    _image_cache[key] = res
    return res


# ---------- markdown, icons, logos ----------

_md = md_lib.Markdown(extensions=["extra", "sane_lists"])


def _external(html_text):
    def fix(m):
        tag = m.group(0)
        if 'href="http' in tag and "rel=" not in tag:
            return tag[:-1] + ' rel="noopener">'
        return tag
    return re.sub(r"<a [^>]*>", fix, html_text)


def _enhance_tables(html_text):
    """Attach header labels to table cells so markdown tables stack cleanly on mobile."""
    def fix_table(m):
        tbl = m.group(0)
        headers = [re.sub(r"<[^>]+>", "", h).strip() for h in re.findall(r"<th[^>]*>(.*?)</th>", tbl, re.S)]
        if not headers:
            return '<div class="table-wrap">%s</div>' % tbl

        def fix_row(rm):
            row = rm.group(0)
            idx = [0]

            def fix_td(cm):
                col = idx[0]
                idx[0] += 1
                label = htmllib.escape(headers[col]) if col < len(headers) else ""
                attrs = cm.group(1)
                if label and "data-label=" not in attrs:
                    attrs = '%s data-label="%s"' % (attrs, label)
                return "<td%s>%s</td>" % (attrs, cm.group(2))

            return re.sub(r"<td([^>]*)>(.*?)</td>", fix_td, row, flags=re.S)

        tbl = re.sub(r"<tbody>(.*?)</tbody>", lambda bm: "<tbody>%s</tbody>" % re.sub(r"<tr[^>]*>.*?</tr>", fix_row, bm.group(1), flags=re.S), tbl, flags=re.S)
        return '<div class="table-wrap">%s</div>' % tbl

    return re.sub(r"<table>.*?</table>", fix_table, html_text, flags=re.S)


def md_block(text):
    _md.reset()
    return Markup(_enhance_tables(_external(_md.convert(text or ""))))


def plain_text(md_str):
    """Strip markdown link syntax to plain text for JSON-LD structured data."""
    return re.sub(r"\[([^\]]+)\]\([^\)]+\)", r"\1", md_str or "").strip()


def person_node(site):
    same_as = [
        site.get("linkedin"),
        site.get("instagram"),
        site.get("threads"),
        site.get("youtube"),
        site.get("github"),
        "https://www.kini-ai.com",
        "https://doi.org/10.5281/zenodo.24854453",
        "https://imaginingthedigitalfuture.org/as-we-say-in-africa-when-two-elephants-fight-the-grass-suffers-as-ai-advances-there-will-be-pushback-pain-and-correction-before-real-stability-emerges/",
        "https://businessday.ng/news/article/how-rotimi-awaye-is-turning-ai-awareness-into-real-use-in-nigeria/",
    ]
    if site.get("orcid"):
        same_as.append(site["orcid"])
    return {
        "@type": "Person",
        "@id": site["url"] + "/#person",
        "name": site["name"],
        "url": site["url"] + "/",
        "image": site["url"] + "/assets/photos/og.jpg",
        "jobTitle": "AI Education & Governance Practitioner",
        "description": site.get("description", ""),
        "email": "mailto:" + site["email"] if site.get("email") else None,
        "homeLocation": {"@type": "Place", "name": "Gothenburg, Sweden"},
        "worksFor": {
            "@type": "Organization",
            "name": "Kini AI",
            "url": "https://www.kini-ai.com",
        },
        "knowsAbout": [
            "AI Governance",
            "AI Safety",
            "AI Policy",
            "AI in Education",
            "EU AI Act",
            "ISO/IEC 42001",
            "AI Literacy",
        ],
        "sameAs": [u for u in same_as if u],
    }


def home_json_ld(site):
    person = {k: v for k, v in person_node(site).items() if v is not None}
    graph = [
        {
            "@type": "WebSite",
            "@id": site["url"] + "/#website",
            "url": site["url"] + "/",
            "name": site["name"],
            "description": site.get("description", ""),
            "publisher": {"@id": site["url"] + "/#person"},
        },
        person,
    ]
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False)


def about_json_ld(site):
    person = {k: v for k, v in person_node(site).items() if v is not None}
    graph = [
        {
            "@type": "ProfilePage",
            "url": site["url"] + "/about/",
            "name": "About " + site["name"],
            "mainEntity": {"@id": site["url"] + "/#person"},
        },
        person,
    ]
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False)


def guide_json_ld(page, site):
    page_url = site["url"] + "/governance/guide/"
    author = {
        "@type": "Person",
        "name": site["name"],
        "url": site["url"] + "/about/",
        "jobTitle": "AI Education & Governance Practitioner",
        "sameAs": [u for u in [site.get("linkedin"), site.get("instagram"), "https://doi.org/10.5281/zenodo.24854453"] if u],
    }
    graph = [
        {
            "@type": "Article",
            "headline": page["title"],
            "description": page.get("description", ""),
            "url": page_url,
            "datePublished": page.get("updated_iso", "2026-12-07"),
            "dateModified": page.get("updated_iso", "2026-12-07"),
            "author": author,
            "publisher": {"@type": "Person", "name": site["name"], "url": site["url"] + "/"},
        },
        {
            "@type": "DefinedTermSet",
            "name": page["title"],
            "description": page.get("description", ""),
            "url": page_url,
            "hasDefinedTerm": [
                {
                    "@type": "DefinedTerm",
                    "name": t["term"],
                    "description": plain_text(t["meaning"]),
                    "url": "%s#%s" % (page_url, t["id"]),
                    "inDefinedTermSet": page_url,
                }
                for t in page.get("terms", [])
            ],
        },
        {
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Home", "item": site["url"] + "/"},
                {"@type": "ListItem", "position": 2, "name": "Governance", "item": site["url"] + "/governance/"},
                {"@type": "ListItem", "position": 3, "name": page["title"], "item": page_url},
            ],
        },
    ]
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False)


def radar_json_ld(page, site):
    page_url = site["url"] + "/radar/"
    graph = [
        {
            "@type": "CollectionPage",
            "name": page["title"],
            "description": page.get("description", ""),
            "url": page_url,
            "author": {"@type": "Person", "name": site["name"], "url": site["url"] + "/about/"},
            "publisher": {"@type": "Person", "name": site["name"], "url": site["url"] + "/"},
        },
        {
            "@type": "Dataset",
            "name": "Global AI Governance Institutions Register",
            "description": "Searchable global directory of AI governance laws, national strategies, technical standards, AI lab safety frameworks, and education policies compiled by Rotimi Awaye.",
            "url": page_url + "#directory",
            "creator": {"@type": "Person", "name": site["name"], "url": site["url"] + "/about/"},
            "license": "https://creativecommons.org/licenses/by/4.0/",
        },
        {
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Home", "item": site["url"] + "/"},
                {"@type": "ListItem", "position": 2, "name": page["title"], "item": page_url},
            ],
        },
    ]
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False)


def radar_subpage_json_ld(page, site, slug, crumb_name):
    page_url = site["url"] + "/radar/%s/" % slug
    graph = [
        {
            "@type": "CollectionPage",
            "name": page["title"],
            "description": page.get("description", ""),
            "url": page_url,
            "author": {"@type": "Person", "name": site["name"], "url": site["url"] + "/about/"},
            "publisher": {"@type": "Person", "name": site["name"], "url": site["url"] + "/"},
        },
        {
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Home", "item": site["url"] + "/"},
                {"@type": "ListItem", "position": 2, "name": "Global AI Radar", "item": site["url"] + "/radar/"},
                {"@type": "ListItem", "position": 3, "name": crumb_name, "item": page_url},
            ],
        },
    ]
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False)


def post_json_ld(post, site):
    post_url = site["url"] + post["url"]
    date_iso = post["date"].isoformat()
    graph = [
        {
            "@type": "Article",
            "headline": post["title"],
            "description": post.get("summary", ""),
            "url": post_url,
            "datePublished": date_iso,
            "dateModified": date_iso,
            "author": {
                "@type": "Person",
                "name": site["name"],
                "url": site["url"] + "/about/",
                "jobTitle": "AI Education & Governance Practitioner",
            },
            "publisher": {"@type": "Person", "name": site["name"], "url": site["url"] + "/"},
        },
        {
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Home", "item": site["url"] + "/"},
                {"@type": "ListItem", "position": 2, "name": "Publications", "item": site["url"] + "/publications/"},
                {"@type": "ListItem", "position": 3, "name": post["title"], "item": post_url},
            ],
        },
    ]
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False)


def podcast_series_json_ld(page, episodes, site):
    page_url = site["url"] + "/podcast/"
    same_as = [u for u in [page.get("spotify_show_url"), page.get("apple_show_url"), page.get("youtube_playlist_url")] if u]
    series = {
        "@type": "PodcastSeries",
        "@id": page_url + "#series",
        "name": page["title"],
        "description": page.get("description", ""),
        "url": page_url,
        "webFeed": page.get("rss_url", ""),
        "image": site["url"] + page.get("cover", ""),
        "inLanguage": "en",
        "author": {"@type": "Person", "name": site["name"], "url": site["url"] + "/about/"},
        "sameAs": same_as,
    }
    graph = [
        series,
        {
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Home", "item": site["url"] + "/"},
                {"@type": "ListItem", "position": 2, "name": "Podcast", "item": page_url},
            ],
        },
    ]
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False)


def podcast_episode_json_ld(ep, podcast_page, site):
    ep_url = site["url"] + ep["url"]
    date_iso = ep["date"].isoformat()
    episode_node = {
        "@type": "PodcastEpisode",
        "name": ep["title"],
        "description": ep.get("summary", ""),
        "url": ep_url,
        "datePublished": date_iso,
        "episodeNumber": ep.get("episode_number", 1),
        "timeRequired": ep.get("duration_iso", ""),
        "inLanguage": "en",
        "partOfSeries": {
            "@type": "PodcastSeries",
            "@id": site["url"] + "/podcast/#series",
            "name": podcast_page["title"],
            "url": site["url"] + "/podcast/",
        },
        "author": {
            "@type": "Person",
            "name": site["name"],
            "url": site["url"] + "/about/",
            "jobTitle": "AI Education & Governance Practitioner",
        },
    }
    if ep.get("spotify_episode_url"):
        episode_node["sameAs"] = [u for u in [ep.get("spotify_episode_url"), ep.get("youtube_url"), ep.get("apple_url")] if u]
    graph = [
        episode_node,
        {
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Home", "item": site["url"] + "/"},
                {"@type": "ListItem", "position": 2, "name": "Podcast", "item": site["url"] + "/podcast/"},
                {"@type": "ListItem", "position": 3, "name": ep["title"], "item": ep_url},
            ],
        },
    ]
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False)


def md_inline(text):
    out = str(md_block(text)).strip()
    m = re.match(r"^<p>(.*)</p>$", out, re.S)
    return Markup(m.group(1) if m and "</p>" not in m.group(1) else out)


def icon(name):
    path = ROOT / "assets" / "icons" / ("%s.svg" % name)
    if not path.exists():
        die("unknown icon '%s'. Pick one from the list in the CMS." % name)
    svg = re.sub(r"<!--.*?-->", "", path.read_text(), flags=re.S)

    def clean_root(m):
        tag = re.sub(r'\s(class|width|height)="[^"]*"', "", m.group(0))
        return tag.replace("<svg", '<svg class="icon" aria-hidden="true" focusable="false"', 1)

    svg = re.sub(r"<svg\b[^>]*>", clean_root, svg, count=1)
    return Markup(re.sub(r"\s+", " ", svg).strip())


LOGOS = {}


def logo(slug, word=False, eager=False):
    entry = LOGOS.get(slug)
    if entry is None:
        die("unknown logo '%s'. Add it under Logos in the CMS first." % slug)
    name = htmllib.escape(entry["name"])
    if entry.get("image"):
        im = image(entry["image"], (480,))
        scale = entry.get("scale")
        style = ' style="--s:%s"' % scale if scale else ""
        dims = ' width="%d" height="%d"' % (im["width"], im["height"]) if im["width"] else ""
        loading = "" if eager else ' loading="lazy"'
        cls = "logo-img logo-color" if entry.get("color") else "logo-img"
        img_tag = '<img class="%s" src="%s" alt="%s"%s%s%s>' % (cls, im["src"], name, style, dims, loading)
        if entry.get("with_name"):
            return Markup('%s<span class="logo-name">%s</span>' % (img_tag, name))
        return Markup(img_tag)
    if word:
        return Markup('<span class="logo-word">%s</span>' % name)
    ini = htmllib.escape(entry.get("initials") or name[:2].upper())
    return Markup('<span class="logo-mono" aria-hidden="true">%s</span><span class="logo-name">%s</span>' % (ini, name))


def logo_name(slug):
    entry = LOGOS.get(slug)
    if entry is None:
        return slug
    return entry["name"]


def logo_with_name(slug):
    """A logo plus its name, for places where the name should always be readable."""
    entry = LOGOS.get(slug)
    if entry is not None and entry.get("image"):
        return Markup(str(logo(slug)) + '<span class="logo-name">%s</span>' % htmllib.escape(entry["name"]))
    return logo(slug)


def link_rel(url):
    return Markup(' rel="noopener"') if str(url).startswith("http") else Markup("")


def today_local():
    if ZoneInfo is not None:
        try:
            return dt.datetime.now(ZoneInfo("Europe/Stockholm")).date()
        except Exception:
            pass
    return dt.date.today()


def to_date(value):
    if isinstance(value, dt.datetime):
        return value.date()
    if isinstance(value, dt.date):
        return value
    try:
        return dt.date.fromisoformat(str(value)[:10])
    except ValueError:
        return dt.date.today()


def datefmt(value):
    d = to_date(value)
    return "%d %s %d" % (d.day, d.strftime("%B"), d.year)



# ---------- on-page editing ----------
# Templates call ed('hero.subline') to mark an element as editable on the page. The attribute names the
# content file and the field inside it, so the editor knows what to change. Pages that are not in
# EDITABLE_PAGES get no attributes.

@jinja2.pass_context
def ed(ctx, path, kind="text", file=None):
    base = ctx.get("edit_file")
    if not base:
        return Markup("")
    return Markup(' data-edit="%s|%s" data-kind="%s"' % (file or base, path, kind))


@jinja2.pass_context
def ed_img(ctx, path, alt=None):
    base = ctx.get("edit_file")
    if not base:
        return Markup("")
    out = ' data-edit-image="%s|%s"' % (base, path)
    if alt:
        out += ' data-edit-alt="%s|%s"' % (base, alt)
    return Markup(out)


# ---------- publications ----------

def load_posts(today=None):
    if today is None:
        today = today_local()
    posts = []
    scheduled_urls = set()
    pub_dir = CONTENT / "publications"
    if not pub_dir.exists():
        return posts, scheduled_urls
    for path in sorted(pub_dir.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        m = re.match(r"^---\s*\n(.*?)\n---\s*\n?(.*)$", text, re.S)
        if not m:
            die("%s needs front matter between --- lines." % path.name)
        meta = yaml.safe_load(m.group(1)) or {}
        if meta.get("draft"):
            continue
        slug = path.stem
        # drop a leading date from the file name so URLs stay clean
        slug = re.sub(r"^\d{4}-\d{2}-\d{2}-", "", slug)
        post_date = to_date(meta.get("date") or today)
        url = "/publications/%s/" % slug
        if post_date > today:
            scheduled_urls.add(url)
            continue
        cat = meta.get("category") or ""
        if cat and cat not in CATEGORIES:
            die("%s: category '%s' must be one of %s" % (path.name, cat, ", ".join(CATEGORIES)))
        posts.append({
            "slug": slug,
            "title": meta.get("title") or slug.replace("-", " ").title(),
            "date": post_date,
            "category": cat,
            "category_label": CATEGORIES.get(cat, ""),
            "summary": meta.get("summary") or "",
            "cover": meta.get("cover") or "",
            "cover_alt": meta.get("cover_alt") or "",
            "body": md_block(m.group(2)),
            "url": url,
        })
    posts.sort(key=lambda p: p["date"], reverse=True)
    return posts, scheduled_urls


def load_episodes(today=None):
    if today is None:
        today = today_local()
    episodes = []
    pod_dir = CONTENT / "podcast"
    if not pod_dir.exists():
        return episodes
    for path in sorted(pod_dir.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        m = re.match(r"^---\s*\n(.*?)\n---\s*\n?(.*)$", text, re.S)
        if not m:
            die("%s needs front matter between --- lines." % path.name)
        meta = yaml.safe_load(m.group(1)) or {}
        if meta.get("draft"):
            continue
        slug = re.sub(r"^\d{4}-\d{2}-\d{2}-", "", path.stem)
        ep_date = to_date(meta.get("date") or today)
        if ep_date > today:
            continue
        episodes.append({
            "slug": slug,
            "title": meta.get("title") or slug.replace("-", " ").title(),
            "episode_number": meta.get("episode_number", 1),
            "season_number": meta.get("season_number", 1),
            "date": ep_date,
            "duration": meta.get("duration") or "",
            "duration_iso": meta.get("duration_iso") or "",
            "category": meta.get("category") or "",
            "summary": meta.get("summary") or "",
            "spotify_episode_url": meta.get("spotify_episode_url") or "",
            "spotify_embed_id": meta.get("spotify_embed_id") or "",
            "apple_url": meta.get("apple_url") or "",
            "youtube_url": meta.get("youtube_url") or "",
            "youtube_id": meta.get("youtube_id") or "",
            "share_image": meta.get("share_image") or "",
            "body": md_block(m.group(2)),
            "url": "/podcast/%s/" % slug,
        })
    episodes.sort(key=lambda e: (e["date"], e["episode_number"]), reverse=True)
    return episodes


# ---------- build ----------

def file_hash(path):
    return hashlib.sha1(path.read_bytes()).hexdigest()[:8]


def main():
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir()

    site = load_yaml(CONTENT / "site.yml")
    find_nulls(site, "content/site.yml")
    logos_file = load_yaml(CONTENT / "logos.yml")
    find_nulls(logos_file, "content/logos.yml")
    for entry in logos_file.get("logos", []):
        LOGOS[entry["slug"]] = entry
    press = load_yaml(CONTENT / "press.yml")
    find_nulls(press, "content/press.yml")
    today = today_local()
    posts, scheduled_urls = load_posts(today)

    # Static files
    shutil.copytree(ROOT / "assets", DIST / "assets", ignore=shutil.ignore_patterns("_img", "_og"))
    if (CONTENT / "radar-directory.json").exists():
        (DIST / "assets" / "data").mkdir(parents=True, exist_ok=True)
        shutil.copy(CONTENT / "radar-directory.json", DIST / "assets" / "data" / "radar-directory.json")
    shutil.copy(ROOT / "styles.css", DIST / "styles.css")
    shutil.copy(ROOT / "script.js", DIST / "script.js")
    if (ROOT / "admin").exists():
        shutil.copytree(ROOT / "admin", DIST / "admin")
    for name in ("_headers", "_redirects"):
        if (ROOT / name).exists():
            shutil.copy(ROOT / name, DIST / name)

    env = jinja2.Environment(
        loader=jinja2.FileSystemLoader(str(TEMPLATES)),
        autoescape=jinja2.select_autoescape(["html", "xml"]),
        trim_blocks=True,
        lstrip_blocks=True,
        undefined=jinja2.StrictUndefined,
    )
    brand_v = hashlib.sha1(b"".join(
        (ROOT / "assets" / "brand" / p).read_bytes()
        for p in ("logo/horizontal_sky_blue.svg", "logo/horizontal_black_orange.svg", "logo/vertical_sky_blue.svg", "icon/icon_orange.svg")
    )).hexdigest()[:8]

    env.globals.update(
        icon=icon, logo=logo, logo_name=logo_name, logo_with_name=logo_with_name, image=image, link_rel=link_rel,
        site=site, press=press, nav=NAV, categories=CATEGORIES, posts=posts,
        css_v=file_hash(ROOT / "styles.css"), js_v=file_hash(ROOT / "script.js"),
        radar_js_v=file_hash(ROOT / "assets" / "radar.js") if (ROOT / "assets" / "radar.js").exists() else "0",
        brand_v=brand_v,
        cta_path=CTA_PATH, ed=ed, ed_img=ed_img,
        edit_v=file_hash(ROOT / "assets" / "edit" / "edit.js") + file_hash(ROOT / "assets" / "edit" / "edit.css"),
        edit_repo=EDIT_REPO, edit_branch=EDIT_BRANCH,
    )
    env.filters.update(md=md_block, mdi=md_inline, datefmt=datefmt)

    def render(template, out_file, current="", **ctx):
        ctx.setdefault("current", current)
        text = env.get_template(template).render(**ctx)
        out = DIST / out_file
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text, encoding="utf-8")

    def page_file(out_path):
        return "%s/index.html" % out_path if out_path else "index.html"

    # The Illusions of AI series list, shown on each essay page.
    env.globals["series"] = load_yaml(CONTENT / "pages" / "illusions-of-ai.yml")["series"]

    # Generate a branded hero card for any page without a custom share_image.
    def page_og(key, page, out_path):
        if page.get("share_image"):
            img_path = local_path(page["share_image"])
            ver = ("?v=" + file_hash(img_path)) if img_path.exists() else ""
            return site["url"] + page["share_image"] + ver
        if key == "home" and page.get("hero"):
            hero = page["hero"]
            cutout = local_path(hero["image"]) if hero.get("image") else ROOT / "assets/photos/cutout-1100.webp"
            return site["url"] + og_gen.generate_home_card(OG_DIR, hero, cutout, footer_right="rotimiawaye.com")
        head = page.get("head") or {}
        kicker = head.get("num") or ""
        title = head.get("title") or page.get("title") or site["name"]
        lead = head.get("lead") or page.get("description") or ""
        page_title_raw = (page.get("title") or "").strip()
        if page_title_raw and page_title_raw.lower() != title.strip().lower():
            footer_left = page_title_raw
        elif "/" in (out_path or ""):
            minor = {"of", "and", "in", "for", "the", "to", "a"}
            def fmt_seg(seg):
                words = seg.split("-")
                out = []
                for idx, w in enumerate(words):
                    if w.lower() == "ai":
                        out.append("AI")
                    elif idx > 0 and w.lower() in minor:
                        out.append(w.lower())
                    else:
                        out.append(w.capitalize())
                return " ".join(out)
            footer_left = " · ".join(fmt_seg(p) for p in out_path.split("/")[:-1])
        else:
            footer_left = "AI Governance, Safety and Education"
        return site["url"] + og_gen.generate_page_card(
            OG_DIR, key, kicker=kicker, title=title, lead=lead,
            footer_left=footer_left, footer_right="rotimiawaye.com",
        )

    built = []
    home_share = None
    for key, (template, out_path) in PAGES.items():
        page = load_yaml(CONTENT / "pages" / ("%s.yml" % key))
        find_nulls(page, "content/pages/%s.yml" % key)
        if key == "governance-guide":
            if "terms" in page:
                page["terms"] = [
                    t for t in page["terms"]
                    if not t.get("publish_date") or to_date(t["publish_date"]) <= today
                ]
            if scheduled_urls and page.get("deeper", {}).get("items"):
                page["deeper"]["items"] = [
                    it for it in page["deeper"]["items"]
                    if it.get("link") not in scheduled_urls
                ]
        cat_posts = [p for p in posts if p["category"] == page.get("category")] if page.get("category") else []
        full_title = page["title"] if key == "home" else "%s | %s" % (page["title"], site["name"])
        page_share = page_og(key, page, out_path)
        if key == "home":
            home_share = page_share
        if key == "home":
            page_json_ld = home_json_ld(site)
        elif key == "about":
            page_json_ld = about_json_ld(site)
        elif key == "governance-guide":
            page_json_ld = guide_json_ld(page, site)
        elif key == "radar":
            page_json_ld = radar_json_ld(page, site)
        elif key == "radar-briefs":
            page_json_ld = radar_subpage_json_ld(page, site, "briefs", "Briefs")
        elif key == "radar-videos":
            page_json_ld = radar_subpage_json_ld(page, site, "videos", "Videos")
        else:
            page_json_ld = None
        render(template, page_file(out_path), current=out_path.split("/")[0], page=page, page_title=full_title,
               description=page.get("description", ""), url=site["url"] + ("/%s/" % out_path if out_path else "/"),
               share_image=page_share,
               body_class="home" if key == "home" else "", cat_posts=cat_posts,
               noindex=(key == "before-we-press-play-download"),
               json_ld=page_json_ld,
               edit_file=("content/pages/%s.yml" % key) if key in EDITABLE_PAGES else None)
        built.append(out_path or "/")

    # Publications
    publications = load_yaml(CONTENT / "pages" / "publications.yml")
    find_nulls(publications, "content/pages/publications.yml")
    env.globals["blog_closing"] = publications["closing"]
    publications_share = page_og("publications", publications, "publications")
    render("blog-index.html", "publications/index.html", current="publications", page=publications, page_title="%s | %s" % (publications["title"], site["name"]),
           description=publications.get("description", ""), url=site["url"] + "/publications/", share_image=publications_share, body_class="", cat_posts=posts)
    for p in posts:
        cover = image(p["cover"], (800, 1400)) if p["cover"] else None
        if p["cover"]:
            post_share = site["url"] + og_gen.generate_cover_card(OG_DIR, "post-" + p["slug"], local_path(p["cover"]))
        else:
            post_share = site["url"] + og_gen.generate_page_card(
                OG_DIR, "post-" + p["slug"],
                kicker=p["category_label"] or "Publications",
                title=p["title"],
                lead=p["summary"] or publications.get("description", ""),
                footer_left=p["url"],
                footer_right="rotimiawaye.com",
            )
        render("blog-post.html", "publications/%s/index.html" % p["slug"], current="publications", post=p, cover=cover,
               page_title="%s | %s" % (p["title"], site["name"]),
               description=p["summary"] or publications.get("description", ""), url=site["url"] + p["url"],
               share_image=post_share, body_class="post",
               json_ld=post_json_ld(p, site))
    built.append("publications (%d posts)" % len(posts))

    # Podcast (/podcast/ hub + episode pages)
    episodes = load_episodes(today)
    podcast_yml = CONTENT / "pages" / "podcast.yml"
    if podcast_yml.exists():
        podcast_page = load_yaml(podcast_yml)
        find_nulls(podcast_page, "content/pages/podcast.yml")
        env.globals["podcast_closing"] = podcast_page["closing"]
        show_cover = image(podcast_page["cover"], (480, 960)) if podcast_page.get("cover") else None
        podcast_share = page_og("podcast", podcast_page, "podcast")
        render("podcast-index.html", "podcast/index.html", current="podcast", page=podcast_page,
               show_cover=show_cover, episodes=episodes,
               page_title="%s | Podcast | %s" % (podcast_page["title"], site["name"]),
               description=podcast_page.get("description", ""), url=site["url"] + "/podcast/",
               share_image=podcast_share, body_class="",
               json_ld=podcast_series_json_ld(podcast_page, episodes, site))
        for ep in episodes:
            if ep["share_image"]:
                ep_img = local_path(ep["share_image"])
                ver = ("?v=" + file_hash(ep_img)) if ep_img.exists() else ""
                ep_share = site["url"] + ep["share_image"] + ver
            else:
                ep_share = site["url"] + og_gen.generate_page_card(
                    OG_DIR, "podcast-" + ep["slug"],
                    kicker="The AI Agenda · Ep %s" % ep["episode_number"],
                    title=ep["title"],
                    lead=ep["summary"] or podcast_page.get("description", ""),
                    footer_left="/podcast/",
                    footer_right="rotimiawaye.com",
                )
            render("podcast-episode.html", "podcast/%s/index.html" % ep["slug"], current="podcast",
                   ep=ep, page_title="%s | %s" % (ep["title"], site["name"]),
                   description=ep["summary"] or podcast_page.get("description", ""),
                   url=site["url"] + ep["url"], share_image=ep_share, body_class="post",
                   json_ld=podcast_episode_json_ld(ep, podcast_page, site))
        built.append("podcast (%d episodes)" % len(episodes))

    # 404, feed, sitemap, robots
    render("404.html", "404.html", current="", page_title="Page not found | " + site["name"], description="",
           url=site["url"] + "/", share_image=home_share, body_class="")

    feed_items = []
    for p in posts[:20]:
        feed_items.append(
            "<item><title>%s</title><link>%s%s</link><guid>%s%s</guid><pubDate>%s</pubDate><description>%s</description></item>"
            % (xml_escape(p["title"]), site["url"], p["url"], site["url"], p["url"],
               dt.datetime.combine(p["date"], dt.time(9)).strftime("%a, %d %b %Y %H:%M:%S +0000"), xml_escape(p["summary"])))
    (DIST / "publications" / "feed.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>%s</title><link>%s/publications/</link>'
        "<description>%s</description>%s</channel></rss>" % (xml_escape(site["name"]), site["url"], xml_escape(publications.get("description", "")), "".join(feed_items)),
        encoding="utf-8")
    urls = ["/"] + ["/%s/" % p for _, p in NAV] + ["/radar/briefs/", "/radar/videos/", "/before-we-press-play/", "/governance/guide/", "/work/", "/faith-leadership/", "/%s/" % CTA_PATH, "/privacy/", "/publications/", "/podcast/", "/governance/illusions-of-ai/"] + ["/governance/illusions-of-ai/%s/" % s for s in ("learning", "connection", "reality", "safety")] + [p["url"] for p in posts] + [e["url"] for e in episodes]
    (DIST / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">%s</urlset>'
        % "".join("<url><loc>%s%s</loc></url>" % (site["url"], u) for u in urls), encoding="utf-8")
    (DIST / "robots.txt").write_text("User-agent: *\nAllow: /\nDisallow: /admin/\nSitemap: %s/sitemap.xml\n" % site["url"], encoding="utf-8")

    print("Built %d pages into dist/: %s" % (len(built) + len(posts), ", ".join(built)))


if __name__ == "__main__":
    main()
