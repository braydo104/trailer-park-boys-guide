# Trailer Park Boys Guide (simple web app)

A small offline-friendly episode guide app with search + season filter.

## Run it

Because browsers block ES module imports from `file://`, run a tiny local server.

### Option A: Python (recommended if installed)

From this folder:

```bash
python -m http.server 5500
```

Then open:

- http://localhost:5500

### Option B: Node (if installed)

```bash
npx serve .
```

## Add episodes

Edit `data/episodes.js`.

**Tip:** Keep descriptions original (don’t copy/paste from Wikipedia/IMDB/Netflix).

## Copyright / disclaimer

- © 2026 Trailer Park Boys Guide (fan-made).
- Trailer Park Boys and related names/characters are the property of their respective rights holders.
- This project is unofficial and not affiliated with any rights holder.
