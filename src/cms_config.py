#!/usr/bin/env python3
"""Generates admin/config.yml (the Decap CMS setup) from the page structure.

    python3 src/cms_config.py

Run it after changing the shape of any file in content/. The labels and hints
written here are what the client sees in the editor, so keep them plain.
"""
import pathlib

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
REPO = "awaye/rotimiawaye"

ICONS = sorted(p.stem for p in (ROOT / "assets" / "icons").glob("*.svg"))
CATEGORIES = [("Governance", "governance"), ("Education", "education")]


# ---------- field helpers ----------

def s(label, name, hint=None, required=True):
    f = {"label": label, "name": name, "widget": "string", "required": required}
    if hint:
        f["hint"] = hint
    return f


def t(label, name, hint=None, required=True):
    f = {"label": label, "name": name, "widget": "text", "required": required}
    if hint:
        f["hint"] = hint
    return f


def img(label, name, hint=None, required=True):
    f = {"label": label, "name": name, "widget": "image", "required": required}
    if hint:
        f["hint"] = hint
    return f


def link(label="Link", name="link", hint="Optional. A web address, or a page such as /work/."):
    return s(label, name, hint, required=False)


def icon(name="icon", label="Icon"):
    return {"label": label, "name": name, "widget": "select", "options": ICONS, "default": ICONS[0]}


def logo(name="logo", label="Organisation"):
    return {
        "label": label, "name": name, "widget": "relation", "collection": "settings", "file": "logos",
        "search_fields": ["logos.*.name"], "value_field": "logos.*.slug", "display_fields": ["logos.*.name"],
        "hint": "Choose from the list. To add a new one, use Logos under Site settings.",
    }


def obj(label, name, fields, hint=None):
    f = {"label": label, "name": name, "widget": "object", "collapsed": False, "fields": fields}
    if hint:
        f["hint"] = hint
    return f


def lst(label, name, fields, summary=None, hint=None, label_singular=None):
    f = {"label": label, "name": name, "widget": "list", "fields": fields}
    if summary:
        f["summary"] = summary
    if hint:
        f["hint"] = hint
    if label_singular:
        f["label_singular"] = label_singular
    return f


def strings(label, name, hint=None):
    f = {"label": label, "name": name, "widget": "list", "field": s("Item", "item")}
    if hint:
        f["hint"] = hint
    return f


def hidden(name):
    return {"label": name, "name": name, "widget": "hidden"}


def page_head(num_hint="The small number or word above the title"):
    return obj("Page heading", "head", [s("Small label", "num", num_hint), s("Title", "title"), t("Intro line", "lead")])


def page_head_text():
    return obj("Page heading", "head", [s("Small label", "num"), s("Title", "title"), t("Intro line", "lead"),
                                        t("Paragraph under the intro", "text", required=False)])


def bridge():
    return obj("Link to the related topic", "bridge", [s("Heading", "title"), t("Text", "text"), s("Link label", "link_label"), s("Link", "link")])


def closing():
    return obj("Closing banner (black, at the bottom)", "closing", [s("Heading", "heading"), t("Text", "text")])


def seo(page_title_hint="Shown in the browser tab and in search results"):
    return [s("Page title", "title", page_title_hint), t("Description", "description", "One or two sentences for search results and link previews")]


def soon(prefix, label_hint="Shown in bold, for example: Coming soon."):
    return [s("Placeholder label", prefix + "soon_label", label_hint), t("Placeholder text", prefix + "soon_text")]


ROW = lambda: [icon(), s("Title", "title"), t("Text", "text"), link()]
ROW_TITLE = lambda: [s("Title", "title"), t("Text", "text")]


def file(label, path, name, fields, **extra):
    d = {"label": label, "name": name, "file": path, "fields": fields}
    d.update(extra)
    return d


def pages():
    f = []
    f.append(file("Home", "content/pages/home.yml", "home", seo() + [
        obj("Top section (hero)", "hero", [
            s("Name (main page heading)", "name"),
            s("Descriptor beside the name", "descriptor"),
            s("Headline, first line", "headline_top"), s("Headline, second line", "headline_bottom"),
            s("Line under the headline", "subline"), t("Paragraph under the headline", "text"),
            s("Button label", "button"), s("Button link", "button_link", "For example /before-we-press-play/#download"),
            s("Second button label", "secondary_button", "Optional outline button beside the main button.", required=False),
            link("Second button link", "secondary_link", "Optional. Page address for the second button, such as /lets-talk/."),
            s("Small note under the buttons", "note", required=False),
            img("Photo", "image", "A cut-out photo with a transparent background (PNG or WebP), at least 1100 pixels wide."),
            s("Photo description", "image_alt", "For people who cannot see the image"),
        ]),
        obj("Introduction", "intro", [s("Heading", "title"), t("Large statement", "statement")]),
        lst("The two topics (Governance and Education cards)", "lanes", [
            icon(), s("Category label", "tag"), s("Title", "name"), t("Text", "text"),
            s("Link", "link", "A page such as /governance/")], summary="{{fields.name}}"),
        obj("Proof heading", "proof", [s("Heading", "title")]),
        lst("Facts (three numbers)", "facts", [icon(), s("Number", "value"), s("Description", "label")], summary="{{fields.value}}"),
        obj("About me, briefly", "about", [s("Heading", "title"),
                                            t("Paragraph", "text", "You can add a link like this: [Kini AI](https://www.kini-ai.com)"),
                                            s("Link label", "link_label")]),
        closing(),
    ]))
    f.append(file("Education", "content/pages/education.yml", "education", seo() + [hidden("category"),
        page_head_text(),
        obj("My approach", "thinking", [s("Heading", "title"), t("Quote", "quote"), t("Large statement", "text")]),
        obj("What I work on", "questions", [s("Heading", "title"), lst("Items", "items", ROW(), summary="{{fields.title}}")]),
        obj("Project 1 Million", "project", [
            s("Small label", "tag"), s("Title", "title"), t("Large statement", "statement"), t("Paragraph", "text"),
            s("Primary button label", "link_label", required=False), link("Primary button link", "link"),
            s("Download button label", "download_label", required=False), link("Download file link", "download_link"),
            s("External page label", "site_label", required=False), link("External page link", "site_link"),
        ]),
        obj("Summit", "summit", [s("Heading", "title"), t("Text", "text"), s("Link label", "link_label", required=False), link()]),
        obj("Training", "training", [s("Heading", "title"), t("Text", "text")]),
        obj("Writing on learning", "publications", [s("Heading", "title"), lst("Items", "items", ROW(), summary="{{fields.title}}")] + soon("")),
        bridge(),
        closing(),
    ]))
    f.append(file("Governance", "content/pages/governance.yml", "governance", seo() + [hidden("category"),
        page_head_text(),
        obj("Focus areas", "focus", [s("Heading", "title"), lst("Items", "items", ROW(), summary="{{fields.title}}")]),
        obj("Before We Press Play", "framework", [
            s("Heading", "title"), s("Large statement", "statement"), t("Paragraph", "text"),
            s("Primary button label", "link_label", required=False), link("Primary link", "link"),
            s("Zenodo button label", "zenodo_label", required=False), link("Zenodo link", "zenodo_link"),
            s("Placeholder label", "soon_label", required=False), t("Placeholder text", "soon_text", required=False),
        ]),
        obj("The Illusions of AI", "illusions", [s("Heading", "title"), s("Series link label", "link_label", required=False),
                                                 s("Series link", "link", required=False), t("Note", "note"),
                                                 lst("Items", "items", ROW(), summary="{{fields.title}}")]),
        obj("More governance work", "research", [
            s("Heading", "title"), lst("Items", "items", ROW(), summary="{{fields.title}}"),
            s("Label above the training courses", "study_label"),
            lst("Study and training", "study", [logo(), s("Title", "title"), t("Text", "text")], summary="{{fields.title}}"),
        ] + soon("")),
        bridge(),
        closing(),
    ]))
    f.append(file("Faith + Leadership", "content/pages/faith-leadership.yml", "faith_leadership", seo() + [hidden("category"),
        page_head(),
        obj("Articles, talks and teaching", "articles", [s("Heading", "title")] + soon("")),
        obj("Leadership background", "leadership", [s("Heading", "title"), lst("Items", "items", [icon(), s("Title", "title"), t("Text", "text")], summary="{{fields.title}}")]),
        closing(),
    ]))
    f.append(file("Work", "content/pages/work.yml", "work", seo() + [
        page_head(),
        obj("Selected work", "project", [
            s("Small label", "tag"), s("Title", "title"), t("Large statement", "statement"), t("Paragraph", "text"),
            s("Primary button label", "link_label", required=False), link("Primary button link", "link"),
            s("Download button label", "download_label", required=False), link("Download file link", "download_link"),
            s("External page label", "site_label", required=False), link("External page link", "site_link"),
        ]),
        obj("Advisory", "advisory", [icon(), s("Heading", "title"), t("Text", "text"),
                                      lst("Clients", "clients", [logo(), s("Industry", "note")], summary="{{fields.logo}}: {{fields.note}}")]),
        obj("Before We Press Play", "framework", [icon(), s("Heading", "title"), t("Text", "text"), s("Link label", "link_label"), s("Link", "link")]),
        obj("Speaking", "speaking", [icon(), s("Heading", "title"), lst("Items", "items", ROW(), summary="{{fields.title}}")]),
        obj("Projects", "projects", [icon(), s("Heading", "title"), lst("Items", "items", ROW(), summary="{{fields.title}}")]),
        obj("Partnerships", "partnerships", [icon(), s("Heading", "title"), lst("Partners", "tiles", [logo(), s("Title", "title"), t("Text", "text")], summary="{{fields.title}}")]),
        closing(),
    ]))
    f.append(file("About", "content/pages/about.yml", "about", seo() + [
        page_head(),
        obj("Biography", "bio", [s("Heading", "title"), img("Photo", "photo", "Upload a portrait. It is resized automatically."), s("Photo description", "photo_alt"),
                                  t("Large statement", "statement"),
                                  {"label": "Paragraphs", "name": "paragraphs", "widget": "list", "field": t("Paragraph", "paragraph", "You can add links like this: [Kini AI](https://www.kini-ai.com)")}]),
        obj("In my words", "words", [s("Heading", "title"), t("Text", "text")]),
        obj("Selected work", "selected", [s("Heading", "title"), lst("Items", "items", ROW(), summary="{{fields.title}}"), s("Link label", "link_label"), s("Link", "link")]),
        obj("Background", "background", [s("Heading", "title"), lst("Items", "items", [s("When", "when", "For example: 2023 to now"), s("Title", "title"), t("Text", "text")], summary="{{fields.when}}: {{fields.title}}")]),
        obj("Philosophy", "philosophy", [s("Heading", "title"), t("Principle (large line)", "principle", required=False), t("Quote", "quote"), lst("Values", "values", [s("Name", "name"), t("Meaning", "text")], summary="{{fields.name}}")]),
        obj("Recognition", "recognition", [s("Heading", "title"), lst("Items", "items", [logo(), s("Title", "title"), t("Text", "text")], summary="{{fields.title}}")]),
        obj("Affiliations", "affiliations", [s("Heading", "title"), lst("Items", "items", [logo(), s("Role", "note")], summary="{{fields.logo}}: {{fields.note}}")]),
        obj("Faith and leadership", "faith", [s("Heading", "title"), t("Text", "text"), s("Link label", "link_label"), s("Link", "link")]),
        obj("Press heading", "press", [s("Heading", "title", "The press items themselves are edited under Press.")]),
        closing(),
    ]))
    f.append(file("Let's Talk (enquiry form)", "content/pages/lets-talk.yml", "lets_talk", seo() + [
        page_head(),
        obj("Ways to work with me", "ways", [s("Heading", "title"), lst("Items", "items", ROW(), summary="{{fields.title}}")]),
        obj("Left column", "side", [s("Heading", "title"), s("Text before the email address", "note")]),
        obj("Form", "form", [s("Question above the options", "reason_label"),
                             strings("Options", "reasons", "The reasons people can choose from"),
                             s("Name label", "name_label"), s("Email label", "email_label"), s("Organisation label", "org_label"),
                             s("Message label", "message_label"), s("Button", "button"),
                             t("Privacy line under the button", "privacy_note", "You can add a link like this: [Privacy notice](/privacy/)")]),
    ]))
    f.append(file("Privacy notice", "content/pages/privacy.yml", "privacy", seo() + [
        page_head(), s("Last updated", "updated"),
        lst("Sections", "sections", [s("Heading", "title"), {"label": "Text", "name": "text", "widget": "markdown"}], summary="{{fields.title}}"),
        closing(),
    ]))
    f.append(file("The Illusions of AI (series page)", "content/pages/illusions-of-ai.yml", "illusions_of_ai", seo() + [
        page_head_text(),
        obj("The essays", "series", [s("Heading", "title"), t("Note", "note"), lst("Essays", "items", ROW(), summary="{{fields.title}}")]),
        closing(),
    ]))
    for slug, name in (("learning", "Learning"), ("connection", "Connection"), ("reality", "Reality"), ("safety", "Safety")):
        f.append(file("The Illusion of %s (summary)" % name, "content/pages/illusion-of-%s.yml" % slug, "illusion_of_" + slug, seo() + [
            page_head(), s("First published on Kini AI", "published"), s("Full essay link", "original"),
            lst("Sections", "sections", [s("Heading", "title"), {"label": "Text", "name": "text", "widget": "markdown"}], summary="{{fields.title}}"),
            closing(),
        ]))
    f.append(file("AI Governance, Policy and Safety Guide", "content/pages/governance-guide.yml", "governance_guide", seo() + [
        s("Last updated (display)", "updated"),
        s("Last updated (ISO date, YYYY-MM-DD)", "updated_iso"),
        t("Practical guide notice", "notice"),
        page_head_text(),
        s("Terms heading", "terms_heading"),
        lst("Terms and concepts", "terms", [
            s("Anchor ID (lowercase with hyphens)", "id"),
            s("Term", "term"),
            {"label": "Pillar", "name": "pillar", "widget": "select", "options": ["Governance", "Policy", "Safety"]},
            t("Plain meaning", "meaning"),
            t("Why it matters in practice", "practice"),
            t("Where it shows up", "where"),
            s("Publish date (optional, YYYY-MM-DD)", "publish_date", "Leave blank to publish now, or set a future date to auto-publish at 08:00 Stockholm time.", required=False),
        ], summary="{{fields.term}} ({{fields.pillar}})", label_singular="Term"),
        s("Laws heading", "laws_heading"),
        t("Laws intro", "laws_intro"),
        lst("Laws and standards", "laws", [
            s("Name", "title"),
            s("Published by", "publisher"),
            s("Type", "type"),
            t("What it does", "text"),
        ], summary="{{fields.title}}", label_singular="Law or standard"),
        obj("Go deeper", "deeper", [s("Heading", "title"), lst("Links", "items", ROW(), summary="{{fields.title}}")]),
        closing(),
    ]))
    f.append(file("Thank-you page", "content/pages/thanks.yml", "thanks", seo() + [
        page_head(), s("Link label", "back_label")]))
    f.append(file("Publications page (list)", "content/pages/publications.yml", "publications_page", seo() + [
        page_head(), s("Text when there are no publications yet", "empty_text"), closing()]))
    f.append(file("Podcast page (list)", "content/pages/podcast.yml", "podcast_page", seo() + [
        page_head(),
        img("Show cover art", "cover", "Square podcast artwork.", required=False),
        s("Cover art description", "cover_alt", required=False),
        s("Spotify show URL", "spotify_show_url", required=False),
        s("Apple Podcasts URL", "apple_show_url", required=False),
        s("YouTube playlist URL", "youtube_playlist_url", required=False),
        s("RSS feed URL", "rss_url", required=False),
        s("Text when there are no episodes yet", "empty_text"),
        closing(),
    ]))
    f.append(file("Before We Press Play (v1.0)", "content/pages/before-we-press-play.yml", "before_we_press_play", seo() + [
        page_head(),
        obj("Version and DOI strip", "meta", [
            s("Version label", "version"), s("DOI label", "doi_label"), s("DOI URL", "doi_url"),
            s("Licence label", "licence_label"), s("Licence URL", "licence_url"),
            s("Primary button", "primary_cta"), s("Zenodo button", "zenodo_cta"),
        ]),
        obj("Overview", "overview", [
            s("Heading", "title"), t("Core question statement", "statement"),
            {"label": "Paragraphs", "name": "paragraphs", "widget": "list", "field": t("Paragraph", "paragraph")},
            s("Boundary label", "boundary_label"), t("Boundary text", "boundary_text"),
        ]),
        obj("The 8 steps", "steps", [s("Heading", "title"), lst("Steps", "items", [icon(), s("Title", "title"), t("Text", "text")], summary="{{fields.title}}")]),
        obj("What is in v1.0", "pack", [s("Heading", "title"), lst("Documents", "items", [icon(), s("Title", "title"), t("Text", "text")], summary="{{fields.title}}")]),
        obj("Standards alignment", "standards", [
            s("Heading", "title"), s("Statement", "statement"), t("Intro", "text"),
            lst("Groups", "items", [icon(), s("Title", "title"), t("Text", "text")], summary="{{fields.title}}"),
        ]),
        obj("Download funnel form", "download", [
            s("Heading", "title"), t("Side note", "side_note"), t("Form intro", "intro"),
            s("Name label", "name_label"), s("Email label", "email_label"), s("Organisation label", "org_label"),
            s("Use-case label", "role_label"), strings("Use-case options", "roles"),
            t("Updates checkbox label", "updates_label"), t("Privacy note", "privacy_note"), s("Button label", "button"),
        ]),
        obj("Citation", "citation", [s("Heading", "title"), t("Recommended citation", "text"), t("Attribution note", "note")]),
        closing(),
    ]))
    f.append(file("Before We Press Play (Download page)", "content/pages/before-we-press-play-download.yml", "before_we_press_play_download", seo() + [
        page_head(),
        obj("Bundle", "bundle", [
            s("Heading", "title"), s("Statement", "statement"), t("Text", "text"),
            s("ZIP button label", "zip_label"), s("ZIP file path", "zip_url"),
            s("Zenodo button label", "zenodo_label"), s("Zenodo URL", "zenodo_url"),
        ]),
        obj("Individual files", "files", [s("Heading", "title"), lst("Files", "items", ROW(), summary="{{fields.title}}")]),
        s("Back link label", "back_label"),
        closing(),
    ]))
    f.append(file("Global AI Radar", "content/pages/radar.yml", "radar", [
        *seo(),
        page_head(),
        t("Transparency and scope notice", "notice"),
        closing(),
    ]))
    return f


def settings():
    return [
        file("Site settings", "content/site.yml", "site", [
            s("Site name", "name"), s("Website address", "url", "For example https://rotimiawaye.com"),
            s("Email address", "email", "Shown in the footer and on the Let's Talk page"),
            t("Short description", "description"),
            img("Link preview image", "share_image", "The picture shown when the site is shared on WhatsApp, LinkedIn and so on. 1200 by 630 pixels works best."),
            s("Navigation button label", "header_button"),
            s("Footer note", "footer_note", "Optional. Shown after the copyright line.", required=False),
            s("LinkedIn address", "linkedin", required=False),
            s("Instagram address", "instagram", required=False),
            s("YouTube address", "youtube", "Leave blank until your first audio/video episode is live", required=False),
            s("Threads address", "threads", "Used in search-engine structured data", required=False),
            s("GitHub address", "github", "Used in search-engine structured data", required=False),
        ]),
        file("Logos", "content/logos.yml", "logos", [
            lst("Logos", "logos", [
                s("Short code", "slug", "Lowercase letters and dashes only, for example techcabal. Do not change it once the logo is in use."),
                s("Name", "name"),
                s("Initials", "initials", "Shown in a small badge when there is no logo image. Two letters.", required=False),
                img("Logo image", "image", "Optional. A PNG, WebP or SVG with a transparent background, ideally about 600 pixels wide. Logos appear in grey and turn to colour on hover.", required=False),
                {"label": "Size adjustment", "name": "scale", "widget": "number", "value_type": "float", "min": 0.5, "max": 2, "step": 0.05, "default": 1, "required": False,
                 "hint": "Make a logo that looks too small or too large bigger or smaller. 1 is normal."},
            ], summary="{{fields.name}}", label_singular="Logo"),
        ]),
        file("Press", "content/press.yml", "press", [
            s("Label on the home page strip", "label"),
            lst("Press items", "items", [logo("logo", "Outlet"), t("What they covered", "text"), link("Link to the article", "link", "Optional. If set, the logo and tile become clickable.")], summary="{{fields.logo}}", label_singular="Press item"),
        ]),
    ]


def config():
    return {
        "backend": {"name": "github", "repo": REPO, "branch": "main", "base_url": "https://rotimiawaye.com", "auth_endpoint": "api/auth"},
        "site_url": "https://rotimiawaye.com",
        "display_url": "https://rotimiawaye.com",
        "logo_url": "/assets/brand/icon/icon_orange.svg",
        "locale": "en",
        "media_folder": "assets/uploads",
        "public_folder": "/assets/uploads",
        "collections": [
            {
                "name": "publications", "label": "Publications", "label_singular": "Publication", "folder": "content/publications",
                "create": True, "extension": "md", "format": "frontmatter",
                "slug": "{{year}}-{{month}}-{{day}}-{{slug}}", "summary": "{{title}} ({{date}})",
                "sortable_fields": ["date", "title"], "editor": {"preview": False},
                "fields": [
                    s("Title", "title"),
                    {"label": "Date", "name": "date", "widget": "datetime", "date_format": "YYYY-MM-DD", "time_format": False, "format": "YYYY-MM-DD",
                     "default": "{{now}}", "required": False, "hint": "Defaults to today. Pick a future date (YYYY-MM-DD) to auto-publish at 08:00 Stockholm time."},
                    {"label": "Category", "name": "category", "widget": "select",
                     "options": [{"label": a, "value": b} for a, b in CATEGORIES], "hint": "Decides which page the post appears on."},
                    t("Summary", "summary", "One or two sentences. Shown in lists and when the post is shared."),
                    img("Cover image", "cover", "Optional. Upload a large image. It is resized automatically.", required=False),
                    s("Cover image description", "cover_alt", "For people who cannot see the image", required=False),
                    {"label": "Draft", "name": "draft", "widget": "boolean", "default": False, "required": False,
                     "hint": "Switch on to keep the post hidden from the website while you work on it."},
                    {"label": "Post", "name": "body", "widget": "markdown"},
                ],
            },
            {
                "name": "podcast", "label": "Podcast episodes", "label_singular": "Episode", "folder": "content/podcast",
                "create": True, "extension": "md", "format": "frontmatter",
                "slug": "{{year}}-{{month}}-{{day}}-{{slug}}", "summary": "Ep {{episode_number}}: {{title}} ({{date}})",
                "sortable_fields": ["date", "episode_number", "title"], "editor": {"preview": False},
                "fields": [
                    s("Title", "title"),
                    {"label": "Episode number", "name": "episode_number", "widget": "number", "value_type": "int", "default": 1},
                    {"label": "Season number", "name": "season_number", "widget": "number", "value_type": "int", "default": 1, "required": False},
                    {"label": "Date", "name": "date", "widget": "datetime", "date_format": "YYYY-MM-DD", "time_format": False, "format": "YYYY-MM-DD",
                     "default": "{{now}}", "required": False},
                    s("Duration (MM:SS)", "duration", required=False),
                    s("ISO duration (e.g. PT14M49S)", "duration_iso", required=False),
                    {"label": "Category", "name": "category", "widget": "select",
                     "options": [{"label": a, "value": b} for a, b in CATEGORIES], "required": False},
                    t("Summary", "summary", "One or two sentences for episode lists and link previews."),
                    s("Spotify episode URL", "spotify_episode_url", required=False),
                    s("Spotify embed ID", "spotify_embed_id", required=False),
                    s("Apple Podcasts URL", "apple_url", required=False),
                    s("YouTube URL", "youtube_url", required=False),
                    s("YouTube video ID", "youtube_id", required=False),
                    img("Social preview image (1200x630)", "share_image", required=False),
                    {"label": "Draft", "name": "draft", "widget": "boolean", "default": False, "required": False},
                    {"label": "Show notes and transcript", "name": "body", "widget": "markdown"},
                ],
            },
            {"name": "pages", "label": "Pages", "files": pages(), "editor": {"preview": False}},
            {"name": "settings", "label": "Site settings, logos and press", "files": settings(), "editor": {"preview": False}},
        ],
    }


if __name__ == "__main__":
    out = ROOT / "admin" / "config.yml"
    header = ("# Generated by src/cms_config.py. Edit that script, not this file.\n")
    out.write_text(header + yaml.safe_dump(config(), sort_keys=False, allow_unicode=True, width=120), encoding="utf-8")
    print("Wrote", out.relative_to(ROOT))
