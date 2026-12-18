"""Generate dark-mode branded 1200x630 Open Graph / social preview thumbnails from page heroes.

Uses only Pillow (already in requirements.txt) plus the bundled Hubot Sans TTF
weights and rasterized brand marks in src/og_assets/, so it runs identically
locally and on Cloudflare Pages with zero extra dependencies.
"""
import hashlib
import pathlib
import re

from PIL import Image, ImageDraw, ImageFont, ImageOps

ASSETS_DIR = pathlib.Path(__file__).resolve().parent / "og_assets"

WIDTH = 1200
HEIGHT = 630

# Brand Guide dark-mode tokens (Principled Ink + Clarity Blue + Conscious Spark)
BG_TOP = (9, 11, 14)            # #090B0E Principled Ink obsidian
BG_BOT = (19, 25, 35)           # #131923 subtle deep slate glow
BLUE = (160, 217, 239)          # #A0D9EF Clarity Blue
SPARK = (255, 146, 72)          # #FF9248 Conscious Spark
INK = (243, 245, 248)           # #F3F5F8 crisp off-white
INK_SOFT = (160, 168, 181)      # #A0A8B5 soft slate
INK_MUTED = (124, 134, 150)     # #7C8696 muted footer text
RULE_RGB = (42, 49, 61)         # subtle hairline on obsidian

_font_cache = {}
_asset_cache = {}


def _font(name, size):
    key = (name, size)
    if key not in _font_cache:
        _font_cache[key] = ImageFont.truetype(str(ASSETS_DIR / name), size)
    return _font_cache[key]


def _asset(name):
    if name not in _asset_cache:
        _asset_cache[name] = Image.open(ASSETS_DIR / name).convert("RGBA")
    return _asset_cache[name]


def _slugify(value):
    return re.sub(r"[^a-z0-9]+", "-", (value or "page").lower()).strip("-") or "page"


def _clean_text(text):
    if not text:
        return ""
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", str(text))
    text = re.sub(r"[*_`]+", "", text)
    return re.sub(r"\s+", " ", text).strip()


def _gradient_bg():
    """Smooth obsidian-to-slate dark canvas with whisper-quiet Clarity Blue ambient light."""
    gw, gh = 240, 126
    im = Image.new("RGB", (gw, gh))
    px = im.load()
    for y in range(gh):
        for x in range(gw):
            t = 0.65 * (x / (gw - 1)) + 0.35 * (y / (gh - 1))
            r = round(BG_TOP[0] + (BG_BOT[0] - BG_TOP[0]) * t)
            g = round(BG_TOP[1] + (BG_BOT[1] - BG_TOP[1]) * t)
            b = round(BG_TOP[2] + (BG_BOT[2] - BG_TOP[2]) * t)
            px[x, y] = (r, g, b)
    return im.resize((WIDTH, HEIGHT), Image.BILINEAR).convert("RGBA")


def _wrap(draw, text, font, max_width, max_lines):
    words = text.split()
    if not words:
        return []
    lines = []
    cur = words[0]
    for word in words[1:]:
        trial = cur + " " + word
        if draw.textlength(trial, font=font) <= max_width:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    lines.append(cur)

    if len(lines) <= max_lines:
        return lines

    kept = lines[:max_lines]
    last = kept[-1]
    while last and draw.textlength(last + "…", font=font) > max_width:
        parts = last.rsplit(" ", 1)
        if len(parts) == 1:
            last = last[:-1]
        else:
            last = parts[0]
    kept[-1] = last.rstrip(".,;: ") + "…"
    return kept


def _fit_headline(draw, title, max_width, max_lines=3, sizes=(70, 62, 54, 46)):
    for size in sizes:
        f = _font("HubotSansExpanded-Bold.ttf", size)
        words = title.split()
        lines = []
        if words:
            cur = words[0]
            for w in words[1:]:
                trial = cur + " " + w
                if draw.textlength(trial, font=f) <= max_width:
                    cur = trial
                else:
                    lines.append(cur)
                    cur = w
            lines.append(cur)
        if len(lines) <= max_lines and all(draw.textlength(l, font=f) <= max_width for l in lines):
            return f, lines
    f = _font("HubotSansExpanded-Bold.ttf", sizes[-1])
    return f, _wrap(draw, title, f, max_width, max_lines)


def _draw_ami_mark(draw, x, y, h=18):
    """Draw the signature slanted Yoruba ami ohun coral mark."""
    pts = [(x + 8, y), (x + 15, y), (x + 7, y + h), (x, y + h)]
    draw.polygon(pts, fill=SPARK + (255,))


def _logo_name():
    return "logo-og-dark.png" if (ASSETS_DIR / "logo-og-dark.png").exists() else "logo-og.png"


def _draw_chrome(canvas, footer_left, footer_right):
    draw = ImageDraw.Draw(canvas)
    # Top Conscious Spark hairline
    draw.rectangle((0, 0, WIDTH, 6), fill=SPARK + (255,))

    # Brand dark-mode horizontal wordmark top-left
    logo = _asset(_logo_name())
    logo_h = 34
    logo_w = round(logo.width * logo_h / logo.height)
    canvas.alpha_composite(logo.resize((logo_w, logo_h), Image.LANCZOS), (72, 48))

    # Subtle bottom hairline + footer strip
    rule_y = HEIGHT - 82
    draw.line((72, rule_y, WIDTH - 72, rule_y), fill=RULE_RGB + (255,), width=1)

    f_left = _font("HubotSans-Medium.ttf", 20)
    f_right = _font("HubotSans-SemiBold.ttf", 21)
    draw.text((72, rule_y + 24), footer_left, font=f_left, fill=INK_MUTED)
    rw = draw.textlength(footer_right, font=f_right)
    draw.text((WIDTH - 72 - rw, rule_y + 23), footer_right, font=f_right, fill=BLUE)


def _save_card(canvas, out_dir, slug, fingerprint):
    out_dir.mkdir(parents=True, exist_ok=True)
    h = hashlib.sha1(fingerprint.encode("utf-8")).hexdigest()[:8]
    name = "%s-%s.jpg" % (_slugify(slug), h)
    canvas.convert("RGB").save(out_dir / name, "JPEG", quality=90, optimize=True, progressive=True)
    return "/assets/_og/" + name


def _asset_hash(name):
    return hashlib.sha1((ASSETS_DIR / name).read_bytes()).hexdigest()[:8]


def generate_page_card(out_dir, slug, kicker, title, lead, footer_left, footer_right="rotimiawaye.com"):
    """Render an inner-page hero social card matching the dark editorial design."""
    kicker = _clean_text(kicker)
    title = _clean_text(title)
    lead = _clean_text(lead)
    footer_left = _clean_text(footer_left)
    footer_right = _clean_text(footer_right)

    logo_hash = _asset_hash(_logo_name())
    fingerprint = "v4-dark|page|%s|%s|%s|%s|%s|%s" % (logo_hash, kicker, title, lead, footer_left, footer_right)
    canvas = _gradient_bg()
    _draw_chrome(canvas, footer_left, footer_right)

    draw = ImageDraw.Draw(canvas)
    left_x = 72
    max_w = 960

    kicker_display = ""
    if kicker:
        kicker_display = kicker.upper()
        if re.fullmatch(r"\d{2}", kicker_display):
            kicker_display = "ROTIMI AWAYE · " + kicker_display

    f_kick = _font("HubotSans-SemiBold.ttf", 21)
    f_title, title_lines = _fit_headline(draw, title, max_w, max_lines=3, sizes=(70, 62, 54, 46))
    title_step = round(f_title.size * 1.1)

    f_lead = _font("HubotSans-Medium.ttf", 26)
    lead_lines = _wrap(draw, lead, f_lead, max_w, 3) if lead else []
    lead_step = 38

    block_h = 0
    if kicker_display:
        block_h += 46
    block_h += title_step * len(title_lines)
    if lead_lines:
        block_h += 24 + lead_step * len(lead_lines)

    top_band, bot_band = 114, HEIGHT - 96
    y = max(top_band + 12, round(top_band + (bot_band - top_band - block_h) * 0.46))

    if kicker_display:
        _draw_ami_mark(draw, left_x, y + 3, h=18)
        draw.text((left_x + 28, y), kicker_display, font=f_kick, fill=BLUE)
        y += 46

    for line in title_lines:
        draw.text((left_x, y), line, font=f_title, fill=INK)
        y += title_step

    if lead_lines:
        y += 24
        for line in lead_lines:
            draw.text((left_x, y), line, font=f_lead, fill=INK_SOFT)
            y += lead_step

    return _save_card(canvas, out_dir, slug, fingerprint)


def generate_home_card(out_dir, hero, portrait_path, footer_right="rotimiawaye.com"):
    """Render the homepage social card using the dark editorial hero + framed blazer portrait."""
    descriptor = _clean_text(hero.get("descriptor", ""))
    top = _clean_text(hero.get("headline_top", ""))
    bottom = _clean_text(hero.get("headline_bottom", ""))
    headline = (top + " " + bottom).strip()
    text = _clean_text(hero.get("text", ""))
    note = _clean_text(hero.get("note", ""))

    logo_hash = _asset_hash(_logo_name())
    p_src = ASSETS_DIR / "hero-portrait-og.jpg"
    if not p_src.exists():
        p_src = portrait_path
    p_hash = hashlib.sha1(p_src.read_bytes()).hexdigest()[:8] if p_src.exists() else "none"
    fingerprint = "v4-dark|home|%s|%s|%s|%s|%s|%s" % (logo_hash, descriptor, headline, text, note, p_hash)

    canvas = _gradient_bg()
    draw = ImageDraw.Draw(canvas)
    draw.rectangle((0, 0, WIDTH, 6), fill=SPARK + (255,))

    # Framed editorial portrait on the right
    if p_src.exists():
        pw, ph = 370, 462
        px, py = WIDTH - pw - 68, 84
        im = Image.open(p_src).convert("RGB")
        fitted = ImageOps.fit(im, (pw, ph), method=Image.LANCZOS, centering=(0.5, 0.35)).convert("RGBA")
        # Rounded mask
        mask = Image.new("L", (pw, ph), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, pw, ph), radius=18, fill=255)
        canvas.paste(fitted, (px, py), mask)
        draw.rounded_rectangle((px, py, px + pw, py + ph), radius=18, outline=(52, 60, 74, 255), width=2)

    # Dark-mode wordmark top-left
    logo = _asset(_logo_name())
    logo_h = 34
    logo_w = round(logo.width * logo_h / logo.height)
    canvas.alpha_composite(logo.resize((logo_w, logo_h), Image.LANCZOS), (72, 48))

    left_x = 72
    max_w = 640

    y = 132
    if descriptor:
        _draw_ami_mark(draw, left_x, y + 3, h=18)
        f_desc = _font("HubotSans-SemiBold.ttf", 19)
        desc_lines = _wrap(draw, descriptor.upper(), f_desc, max_w - 30, 2)
        for i, line in enumerate(desc_lines):
            draw.text((left_x + 28, y + i * 26), line, font=f_desc, fill=BLUE)
        y += 26 * len(desc_lines) + 22

    # Big hero display headline
    f_title, title_lines = _fit_headline(draw, headline, max_w, max_lines=3, sizes=(62, 56, 50))
    step = round(f_title.size * 1.08)
    for line in title_lines:
        draw.text((left_x, y), line, font=f_title, fill=INK)
        y += step

    if text:
        y += 22
        f_body = _font("HubotSans-Medium.ttf", 22)
        body_lines = _wrap(draw, text, f_body, max_w - 16, 3)
        for line in body_lines:
            draw.text((left_x, y), line, font=f_body, fill=INK_SOFT)
            y += 32

    rule_y = HEIGHT - 76
    draw.line((72, rule_y, 700, rule_y), fill=RULE_RGB + (255,), width=1)
    f_foot = _font("HubotSans-SemiBold.ttf", 21)
    draw.text((72, rule_y + 22), footer_right, font=f_foot, fill=BLUE)

    return _save_card(canvas, out_dir, "home", fingerprint)


def generate_cover_card(out_dir, slug, cover_path):
    """Create a 1200x630 JPEG social card from a blog post's cover image."""
    im = Image.open(cover_path)
    im.load()
    if im.mode != "RGB":
        bg = Image.new("RGB", im.size, (9, 11, 14))
        if im.mode in ("RGBA", "LA") or "transparency" in im.info:
            im = im.convert("RGBA")
            bg.paste(im, mask=im.split()[-1])
            im = bg
        else:
            im = im.convert("RGB")
    fitted = ImageOps.fit(im, (WIDTH, HEIGHT), method=Image.LANCZOS, centering=(0.5, 0.4))
    out_dir.mkdir(parents=True, exist_ok=True)
    h = hashlib.sha1(cover_path.read_bytes()).hexdigest()[:8]
    name = "%s-%s.jpg" % (_slugify(slug), h)
    fitted.save(out_dir / name, "JPEG", quality=88, optimize=True, progressive=True)
    return "/assets/_og/" + name
