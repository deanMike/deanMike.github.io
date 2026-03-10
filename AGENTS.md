# Agents

## Cursor Cloud specific instructions

This is a **Trip Tracker** web app — a static GitHub Pages site (`deanMike.github.io`) built with vanilla HTML/CSS/JS. No build tools, no package manager, no bundler.

### Running the dev server

```
python3 -m http.server 8080
```

Then open `http://localhost:8080/` in a browser.

### Architecture

| File | Purpose |
|---|---|
| `index.html` | Page structure and modal markup |
| `styles.css` | All styling (responsive, mobile-first) |
| `app.js` | Application logic, IndexedDB via Dexie.js (loaded from CDN) |

Data is stored client-side in IndexedDB (two object stores: `destinations`, `priceEntries`). Export/import uses JSON files for backup.

### Notes

- No build step, no linter, no test suite configured.
- Dexie.js v3 is loaded from `unpkg.com` CDN — requires internet on first load.
- All state lives in the browser's IndexedDB. Clearing browser data will lose trips (use Export to back up).
