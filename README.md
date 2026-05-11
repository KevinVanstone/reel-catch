# Reel Catch

A local-first fishing journal built with Next.js App Router, TypeScript, and BEM-styled SCSS.

The first version stores entries in `data/entries.json` and uploaded photos in `public/uploads/fishing/`. It is structured so the file-backed store can later be replaced with a database without changing the main UI shape.

## Getting Started

First, run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Local Data

- Entries: `data/entries.json`
- Photos: `public/uploads/fishing/<entry-id>/`
- API route: `POST /api/entries` accepts multipart form data, including `photos`

## Scripts

```bash
npm run lint
npm run build
```
