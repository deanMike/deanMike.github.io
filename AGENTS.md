# Agents

## Cursor Cloud specific instructions

This is a static GitHub Pages site (`deanMike.github.io`). There are no build tools, package managers, linters, test frameworks, or external dependencies.

### Running the dev server

Serve the site locally with Python's built-in HTTP server:

```
python3 -m http.server 8080
```

Then open `http://localhost:8080/` in a browser. The `index.html` in the repo root is served as the homepage.

### Notes

- There is no build step, no linter, and no test suite configured in this repo.
- The `index.html` is currently empty — a blank page is expected behavior.
- Any static files added to the repo root will be served by GitHub Pages automatically.
