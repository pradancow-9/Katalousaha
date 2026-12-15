# Katalog Usaha — Demo

A modern, lightweight, mobile-friendly demo of a small-business catalog and cash-tracking platform for one sample Indonesian food business ("Rumah Rasa Bu Sari"). Static pages only: HTML5, CSS3 and vanilla ES6+ JavaScript. No framework, no npm install, no build step, no database and no third-party API.

UI copy is in Bahasa Indonesia; amounts are whole rupiah formatted with the `id-ID` locale.

## Pages

| File | Role | Who |
| --- | --- | --- |
| `index.html` | Public landing page: hero with a live preview of the catalog and the owner dashboard, About, three feature cards, product showcase, Latest Updates (fed by published dashboard posts), sample testimonials, footer. | Public |
| `catalog.html` | Customer catalog of the sample store: store info, product cards with photo / name / description / price / availability, search and category filter, quantity chooser, and a "Pesan via WhatsApp" button that only opens a WhatsApp draft. | Public |
| `admin.html` | Owner dashboard (demo login): overview with cash KPIs and date filters, orders, products, expenses, posts, store settings. | Owner |

## Run it locally

**Option A — open the file directly.** Double-click `index.html` or `catalog.html`. Both pages work as plain files in a modern browser. The dashboard also opens as a file in Chromium-based browsers, but some browsers restrict `localStorage` on `file://` URLs, so use a server for the full demo.

**Option B — local static server (recommended, tested).** From the project root:

```bash
python3 -m http.server 8080
```

Then open <http://localhost:8080/> (landing), <http://localhost:8080/catalog.html> (catalog) and <http://localhost:8080/admin.html> (dashboard). Any static file server works.

## Demo login and data

- The dashboard login asks for a display name only. **It is a demo login, not real authentication**: no password, no server, no account. Anyone who opens `admin.html` can enter. Do not type real credentials or real customer data.
- All data (products, store settings, orders, expenses, posts and the demo session) is stored in the browser's `localStorage` under the `katalog-usaha:v1:` namespace. Realistic sample data is created on first use.
- If the browser blocks site storage or it is full, the dashboard keeps working for as long as the page stays open (data is held in memory) and shows a banner saying so; nothing survives a reload in that case.
- Changes made in the dashboard appear in the catalog **only in the same browser on the same origin** (open the catalog in another tab to see it update live). They are **not published to other devices and not shared with customers**. Each device sees its own copy.
- To restore the sample data, use *Pengaturan → Reset data contoh* in the dashboard. To wipe everything, clear the site's storage in the browser.
- A live service for real businesses needs a backend, secure authentication and shared storage (a database), so customers can open the catalog from any device.

## What the demo verifies

1. Editing a product in the dashboard is reflected in the catalog (same browser and origin).
2. Clicking "Pesan via WhatsApp" only opens a draft message — it never creates an order or revenue. Without a store number the button shows a preview of the message instead.
3. An unpaid order ("Belum Dibayar") is excluded from cash received.
4. Marking an order "Lunas" records one full payment with a payment date and updates cash exactly once — repeated clicks or page reloads do not double-count it. "Hapus pembayaran" / "Ubah tanggal bayar" correct a wrongly recorded payment (reports are recalculated); "Batalkan pesanan" is a separate action.
5. Expenses and the date filters (today / this week / this month / custom) update the summary. "Selisih Kas" is cash flow (received − spent), not profit.
6. The public pages and the dashboard work at mobile widths.
7. The core interactions work with motion reduced (`prefers-reduced-motion`): the decorative hero uses a static image and does not load the 3D library.

## Hero visual (Three.js)

The landing hero loads Three.js r175 (WebGPU build) from the jsDelivr CDN through the single script `js/hero-scene.js`, using one dynamic `import()` so nothing blocks the page. It renders with WebGPU where available, falls back to WebGL2, and to a static SVG when neither is available, when the CDN is unreachable, when the OS asks for reduced motion, or when data-saving is on. The rest of the site works without it.

## Deploy

The site is plain static files at the project root with relative asset paths, so any static host works.

### GitHub Pages

1. Create a repository and upload **all files from the project root** to the repository root (keep `.nojekyll`).
2. In the repository open **Settings → Pages**.
3. Under *Build and deployment*, set **Source: Deploy from a branch**, choose your branch (for example `main`) and the **/ (root)** folder, then **Save**.
4. After a minute or two the site is live at `https://<username>.github.io/<repository>/`. `.nojekyll` turns off Jekyll so files and folders starting with an underscore would also be served as-is.

### Vercel

- Push the project to a Git provider and **Import Project** on Vercel (or run `vercel` from the project folder). Framework preset: *Other*, no build command, output directory `./`.
- `vercel.json` enables clean URLs (`/catalog` and `/admin` instead of `/catalog.html` and `/admin.html`).

### Netlify

- **Drag and drop** the project folder onto <https://app.netlify.com/drop>, or connect the Git repository with an empty build command and publish directory `.`.
- `netlify.toml` already sets the publish directory to the project root and adds `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.

## Project structure

```
index.html          landing page
catalog.html        customer catalog
admin.html          owner dashboard (demo login)
css/style.css       all styles: tokens, components, responsive, reduced motion
js/store.js         data layer: localStorage, seed data, validation, order and cash rules, reports
js/ui.js            shared UI helpers: dialogs, confirm, toasts, inline errors, icons
js/landing.js       landing content (showcase, updates, parallax)
js/hero-scene.js    decorative Three.js scene with WebGPU → WebGL → static fallback
js/catalog.js       catalog: search, filter, quantity, WhatsApp link / preview
js/admin.js         dashboard shell: demo login, navigation, overview, settings
js/admin-products.js  product management
js/admin-orders.js    orders and payment flow
js/admin-expenses.js  expenses
js/admin-posts.js     microblog (draft / published)
assets/logo.svg         logo / favicon
assets/img/*.svg        sample product illustrations and placeholder
vercel.json, netlify.toml, .nojekyll   hosting configuration
```

## Configuring the sample store

In the dashboard open *Pengaturan*: set the store name, description and the store's WhatsApp number. With a number saved, the catalog's WhatsApp button opens `wa.me` with a message containing the product name and quantity; the customer still presses send themselves, and the owner records the confirmed order in the dashboard. Without a number, the catalog clearly marks the store as a sample and shows a preview of the message.

Product images accept an `https://` URL or a relative path inside the site; other schemes (`javascript:`, `data:`, `file:`) are rejected. All user-entered text is rendered as text, never as HTML.
