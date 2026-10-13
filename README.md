# Rotimi Awaye website

A static site built from editable content. Hosted on Netlify. Content is edited by the client at `/admin/`.

## How it fits together

| Folder | What it holds |
|---|---|
| `content/` | Everything the client edits: page text (`pages/*.yml`), site settings, logos, press, and blog posts (`blog/*.md`) |
| `templates/` | The page layouts (Jinja). Not edited by the client |
| `styles.css`, `script.js` | Design and behaviour |
| `assets/` | Fonts, brand files, icons, logos, photos. Client uploads go to `assets/uploads/` |
| `src/build.py` | Reads `content/` and `templates/` and writes the finished site to `dist/` |
| `src/cms_config.py` | Generates `admin/config.yml`, the editor's setup |
| `admin/` | The full editor (Decap CMS) |
| `assets/edit/` | The on-page editor (`edit.js`, `edit.css`, vendored `js-yaml`) |
| `netlify/functions/` | GitHub sign-in for the editor |

Netlify runs `pip install -r requirements.txt && python3 src/build.py` on every deploy and publishes `dist/`
(see `netlify.toml`). `dist/` is not committed.

## Working on it locally

```
pip install -r requirements.txt
python3 src/build.py
cd dist && python3 -m http.server 8000     # then open http://localhost:8000
```

If you change the shape of a file in `content/` (add or rename a field), update `src/cms_config.py`, run
`python3 src/cms_config.py`, and update the matching template.

## On-page editing

Open any page with `?edit`. `script.js` then loads `assets/edit/edit.js`; other visitors download nothing extra.
The editor signs in through the same GitHub OAuth functions as `/admin/`, keeps the token in
`sessionStorage`, and saves changed fields as one commit through the Git Data API. Netlify rebuilds as usual.

Templates opt fields in with `{{ ed('path') }}` (text) and `{{ ed_img('path', 'alt_path') }}` (images), which
write `data-edit` attributes. They only render on pages listed in `EDITABLE_PAGES` in `src/build.py`
(currently home and about); to make another page editable, add it there and mark up its template. Keep the
marked fields in step with the YAML shape. Fields that are not plain strings are left alone.

Saving re-reads each YAML file at the latest commit and rewrites it with js-yaml, so the file is reformatted
(block style) but the content changes only where the editor touched it.

Local testing: on `localhost` only, `?editApi=<url>&editToken=<token>` points the editor at a mock GitHub API.

## More

- `SETUP-CMS.md`: one-time setup of the editor login.
- `CLIENT-GUIDE.md`: plain-language guide for the client.

## Brand

Colours and type follow the April 2026 brand guideline: Hubot Sans (Expanded for headlines), Clarity Blue
`#A0D9EF`, Reflective Mist `#CFECF7`, Conscious Spark `#FF9248`, Grounded Sand `#FFD7B5`, Measured Space
`#F2F2F2`, Principled Ink `#000`.

## Logos and icons

- Icons are from Lucide (ISC licence) in `assets/icons/`; they are chosen from a list in the editor.
- Logos are managed in the editor under Logos. With no image, an organisation shows as an initials tile.
- `assets/logos/simple/` holds open-licence marks for Perplexity, Google and NotebookLM (Simple Icons, CC0).
- Only show logos of organisations that have agreed to be shown (clients, partners, press).

## Forms

The enquiry form posts to Netlify Forms (`data-netlify`). Set the notification email in Netlify under
Forms, Settings and notifications.
