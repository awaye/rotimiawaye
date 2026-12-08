"""Generate branded 1200x630 Open Graph / social preview thumbnails from page heroes.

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

# Brand tokens (from styles.css)
BLUE_TOP = (160, 217, 239)      # #A0D9EF Clarity Blue
MIST_BOT = (212, 239, 249)      # #D4EFF9 Reflective Mist
SPARK = (255, 146, 72)          # #FF9248 Conscious Spark
INK = (0, 0, 0)                 # #000000 Principled Ink
INK_SOFT = (34, 42, 48)         # readable dark charcoal on Clarity Blue
INK_MUTED = (58, 72, 82)
RULE_RGB = (146, 184, 199)      # subtle hairline blended over Clarity Blue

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
    """Smooth diagonal Clarity Blue -> Reflective Mist canvas."""
    gw, gh = 240, 126
    im = Image.new("RGB", (gw, gh))
    px = im.load()
    for y in range(gh):
        for x in range(gw):
            t = 0.65 * (x / (gw - 1)) + 0.35 * (y / (gh - 1))
            r = round(BLUE_TOP[0] + (MIST_BOT[0] - BLUE_TOP[0]) * t)
            g = round(BLUE_TOP[1] + (MIST_BOT[1] - BLUE_TOP[1]) * t)
            b = round(BLUE_TOP[2] + (MIST_BOT[2] - BLUE_TOP[2]) * t)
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


def _fit_headline(draw, title, max_width, max_lines=3, sizes=(76, 66, 58, 50)):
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


def _draw_chrome(canvas, footer_left, footer_right):
    draw = ImageDraw.Draw(canvas)
    # Top Conscious Spark accent bar (matches og-bwpp.jpg)
    draw.rectangle((0, 0, WIDTH, 10), fill=SPARK + (255,))

    # Brand horizontal wordmark top-left
    logo = _asset("logo-og.png")
    logo_h = 34
    logo_w = round(logo.width * logo_h / logo.height)
    canvas.alpha_composite(logo.resize((logo_w, logo_h), Image.LANCZOS), (72, 52))

    # Subtle bottom hairline + footer strip
    rule_y = HEIGHT - 84
    draw.line((72, rule_y, WIDTH - 72, rule_y), fill=RULE_RGB + (255,), width=2)

    f_left = _font("HubotSans-Medium.ttf", 21)
    f_right = _font("HubotSans-SemiBold.ttf", 22)
    draw.text((72, rule_y + 24), footer_left, font=f_left, fill=INK_MUTED)
    rw = draw.textlength(footer_right, font=f_right)
    draw.text((WIDTH - 72 - rw, rule_y + 23), footer_right, font=f_right, fill=INK)


def _draw_star(canvas, size, center_x, center_y, angle=-10):
    star = _asset("star-og.png")
    scale_h = size
    scale_w = round(star.width * scale_h / star.height)
    s = star.resize((scale_w, scale_h), Image.LANCZOS)
    if angle:
        s = s.rotate(angle, resample=Image.BICUBIC, expand=True)
    x = round(center_x - s.width / 2)
    y = round(center_y - s.height / 2)
    canvas.alpha_composite(s, (x, y))


def _save_card(canvas, out_dir, slug, fingerprint):
    out_dir.mkdir(parents=True, exist_ok=True)
    h = hashlib.sha1(fingerprint.encode("utf-8")).hexdigest()[:8]
    name = "%s-%s.jpg" % (_slugify(slug), h)
    canvas.convert("RGB").save(out_dir / name, "JPEG", quality=90, optimize=True, progressive=True)
    return "/assets/_og/" + name


def _asset_hash(name):
    return hashlib.sha1((ASSETS_DIR / name).read_bytes()).hexdigest()[:8]


def generate_page_card(out_dir, slug, kicker, title, lead, footer_left, footer_right="rotimiawaye.com"):
    """Render an inner-page hero social card matching the live .page-head design."""
    kicker = _clean_text(kicker)
    title = _clean_text(title)
    lead = _clean_text(lead)
    footer_left = _clean_text(footer_left)
    footer_right = _clean_text(footer_right)

    logo_hash = _asset_hash("logo-og.png")
    fingerprint = "v3|page|%s|%s|%s|%s|%s|%s" % (logo_hash, kicker, title, lead, footer_left, footer_right)
    canvas = _gradient_bg()

    # Orange star on right, echoing .page-star and og-bwpp.jpg
    _draw_star(canvas, size=430, center_x=1045, center_y=305, angle=-12)
    _draw_chrome(canvas, footer_left, footer_right)

    draw = ImageDraw.Draw(canvas)
    left_x = 72
    max_w = 755

    # Pre-measure content block so we can vertically center it cleanly between header and footer
    kicker_display = ""
    if kicker:
        kicker_display = kicker.upper()
        if re.fullmatch(r"\d{2}", kicker_display):
            kicker_display = "ROTIMI AWAYE · " + kicker_display

    f_kick = _font("HubotSans-SemiBold.ttf", 22)
    f_title, title_lines = _fit_headline(draw, title, max_w, max_lines=3, sizes=(76, 66, 58, 50))
    title_step = round(f_title.size * 1.08)

    f_lead = _font("HubotSans-Medium.ttf", 27)
    lead_lines = _wrap(draw, lead, f_lead, max_w, 3) if lead else []
    lead_step = 38

    block_h = 0
    if kicker_display:
        block_h += 46
    block_h += title_step * len(title_lines)
    if lead_lines:
        block_h += 22 + lead_step * len(lead_lines)

    # Center visually in the content band (y=118 to y=530) with slight upward bias
    top_band, bot_band = 118, HEIGHT - 102
    y = max(top_band + 12, round(top_band + (bot_band - top_band - block_h) * 0.45))

    if kicker_display:
        draw.rounded_rectangle((left_x, y + 10, left_x + 30, y + 15), radius=2, fill=SPARK + (255,))
        draw.text((left_x + 44, y), kicker_display, font=f_kick, fill=INK)
        y += 46

    for line in title_lines:
        draw.text((left_x, y), line, font=f_title, fill=INK)
        y += title_step

    if lead_lines:
        y += 22
        for line in lead_lines:
            draw.text((left_x, y), line, font=f_lead, fill=INK_SOFT)
            y += lead_step

    return _save_card(canvas, out_dir, slug, fingerprint)


def generate_home_card(out_dir, hero, cutout_path, footer_right="rotimiawaye.com"):
    """Render the homepage social card using the live homepage hero + cutout portrait."""
    descriptor = _clean_text(hero.get("descriptor", ""))
    top = _clean_text(hero.get("headline_top", ""))
    bottom = _clean_text(hero.get("headline_bottom", ""))
    subline = _clean_text(hero.get("subline", ""))
    text = _clean_text(hero.get("text", ""))
    note = _clean_text(hero.get("note", ""))

    logo_hash = _asset_hash("logo-og.png")
    cutout_hash = hashlib.sha1(cutout_path.read_bytes()).hexdigest()[:8] if cutout_path.exists() else "none"
    fingerprint = "v3|home|%s|%s|%s|%s|%s|%s|%s|%s" % (logo_hash, descriptor, top, bottom, subline, text, note, cutout_hash)

    canvas = _gradient_bg()

    # Orange star behind portrait on the right (echoes .hero-figure in home.html)
    _draw_star(canvas, size=440, center_x=975, center_y=240, angle=-8)

    # Portrait cutout anchored cleanly to the bottom-right
    if cutout_path.exists():
        person = Image.open(cutout_path).convert("RGBA")
        target_h = 560
        target_w = round(person.width * target_h / person.height)
        person = person.resize((target_w, target_h), Image.LANCZOS)
        px = WIDTH - target_w - 24
        py = HEIGHT - target_h
        canvas.alpha_composite(person, (px, py))

    # Top bar & wordmark
    draw = ImageDraw.Draw(canvas)
    draw.rectangle((0, 0, WIDTH, 10), fill=SPARK + (255,))
    logo = _asset("logo-og.png")
    logo_h = 34
    logo_w = round(logo.width * logo_h / logo.height)
    canvas.alpha_composite(logo.resize((logo_w, logo_h), Image.LANCZOS), (72, 48))

    left_x = 72
    max_w = 640

    # Descriptor line with orange dash
    y = 122
    if descriptor:
        draw.rounded_rectangle((left_x, y + 10, left_x + 28, y + 15), radius=2, fill=SPARK + (255,))
        f_desc = _font("HubotSans-SemiBold.ttf", 21)
        desc_lines = _wrap(draw, descriptor, f_desc, max_w - 42, 2)
        for i, line in enumerate(desc_lines):
            draw.text((left_x + 42, y + i * 28), line, font=f_desc, fill=INK_SOFT)
        y += 28 * len(desc_lines) + 20

    # Big hero display headline
    f_title = _font("HubotSansExpanded-Bold.ttf", 74)
    for part in (top, bottom):
        if part:
            draw.text((left_x, y), part, font=f_title, fill=INK)
            y += 78

    # Subline with clean spacing below display title
    if subline:
        y += 18
        f_sub = _font("HubotSans-SemiBold.ttf", 28)
        draw.text((left_x, y), subline, font=f_sub, fill=INK)
        y += 40

    # Hero text (up to 3 clean lines so the sentence never cuts off mid-thought)
    if text:
        f_body = _font("HubotSans-Medium.ttf", 21)
        body_lines = _wrap(draw, text, f_body, max_w - 10, 3)
        for line in body_lines:
            draw.text((left_x, y), line, font=f_body, fill=INK_SOFT)
            y += 29

    # Subtle hairline on left column only (clean gap before portrait sleeve)
    rule_y = HEIGHT - 76
    draw.line((72, rule_y, 680, rule_y), fill=RULE_RGB + (255,), width=2)
    f_foot = _font("HubotSans-SemiBold.ttf", 21)
    draw.text((72, rule_y + 20), footer_right, font=f_foot, fill=INK)

    return _save_card(canvas, out_dir, "home", fingerprint)


def generate_cover_card(out_dir, slug, cover_path):
    """Create a 1200x630 JPEG social card from a blog post's cover image."""
    im = Image.open(cover_path)
    im.load()
    if im.mode != "RGB":
        bg = Image.new("RGB", im.size, (255, 255, 255))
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
