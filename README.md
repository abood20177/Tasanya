# Tasanya — tasanya.com

Static "coming soon" site for Tasanya. No build step, no database.

- `index.html` — the page (Arabic RTL, English via the EN toggle or `?lang=en`)
- `assets/hero-photo.jpg` — hero photo. To change it, replace this file with a portrait JPG (about 780×1040, under 150 KB) using the same name.
- `robots.txt`, `llms.txt`, `index.md`, `sitemap.xml` — search and AI discovery
- `.htaccess` — HTTPS redirect, caching, compression (Apache / Hostinger)

Deploy: Hostinger pulls this repository into `public_html`.
