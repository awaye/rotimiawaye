# Rotimi Awaye website

Static site published by Netlify from the repo root. No build step runs on Netlify.

## Structure

Home, Human + AI, Governance, Faith + Leadership, Work, About and Let's Talk (an enquiry form, handled by Netlify Forms), following the client's website brief.

## Editing content

Page content lives in `src/pages/*.html` and the shared header and footer in `src/layout.html`. After any change, regenerate the site:

```
python3 src/build.py
```

This rewrites the HTML files in the repo root (`index.html`, `human-ai/index.html`, ...), which are committed. It also stamps the CSS and JS links with a content hash, so browsers never serve a stale stylesheet. Do not edit the generated HTML directly; it is overwritten.

Placeholders for content still to come are the "Coming soon" blocks (`.soon`) on Human + AI, Governance and Faith + Leadership.

## Brand

Colours and type follow the April 2026 brand guideline: Hubot Sans (Expanded for headlines), Clarity Blue `#A0D9EF`, Reflective Mist `#CFECF7`, Conscious Spark `#FF9248`, Grounded Sand `#FFD7B5`, Measured Space `#F2F2F2`, Principled Ink `#000`. Logos, icons and the star graphic are in `assets/brand/`; photos in `assets/photos/`.

## Forms

The enquiry form posts to Netlify Forms (`data-netlify`). Set the notification email under Netlify: Forms, enquiry, Settings and notifications.

## Logos and icons

- **Icons** are from Lucide (ISC licence) in `assets/icons/`. Use `{{icon:name}}` in a page source to inline one.
- **Logos** are used with `{{logo:slug}}` (tile with mark) or `{{logo:slug:word}}` (plain wordmark, for press). The organisations are listed in `LOGOS` in `src/build.py`.
- Until a real logo exists, an organisation shows as an initials tile. To upgrade it, save the client's logo as `assets/logos/<slug>.svg` (or `.png`, `.webp`, `.jpg`) and run `python3 src/build.py`. Real logos are shown in greyscale, so any colour version works.
- `assets/logos/simple/` holds open-licence marks for Perplexity, Google and NotebookLM (Simple Icons, CC0).
- Only use logos of organisations that have agreed to be shown (clients, partners, press).
