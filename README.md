# PulsePit

FRC & FTC Resource Hub — development in progress.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the hub.

## Adding Content

Create a `.mdx` file in the appropriate `content/` subdirectory with the required frontmatter. See `/about` in the running app for the full schema.

## Categories

Subcategories (and their mini-categories) live in [`lib/constants.ts`](lib/constants.ts); the navbar, filters and submit form all read them from there. Two are for whole-team releases rather than topics:

- `open-alliance`: Open Alliance build threads, kickoff analyses and season recaps.
- `releases` (shown as "Binders, CAD & Code"): technical binders and engineering portfolios, CAD releases, and code repos.

## Link lookup

The **Start from a link** box on `/submit` fills the form in from a link, like the Christmas wishlist does for store links:

- **YouTube** and **GitHub** links are read straight from the browser, so they always work.
- **Everything else** (Chief Delphi threads, team sites, Google Docs, binders) is read by a small helper, [`supabase/functions/fetch-link/index.ts`](supabase/functions/fetch-link/index.ts), because browsers can't read other sites' pages themselves.

It also sorts what it reads: Chief Delphi's `openalliance` tag or an "Open Alliance" title puts a thread in Open Alliance, "technical binder" or "engineering portfolio" puts it in Binders, CAD & Code (so do GitHub repos and Onshape or GrabCAD links), and "FRC" or "FTC" sets the competition. Pasting a link only fills empty fields; the **Fill in from link** button replaces them.

To turn on the helper, in PulsePit's Supabase project (`lwubsoddlmslmcxuobii`):

1. In Supabase, open **Edge Functions > Deploy a new function > Via Editor**.
2. Name it exactly `fetch-link`, replace the sample code with all of [`supabase/functions/fetch-link/index.ts`](supabase/functions/fetch-link/index.ts), and click **Deploy function**.
3. Open the function's **Details** (or **Settings**), turn **off** "Verify JWT with legacy secret" (it may be called "Enforce JWT verification"), and save. The helper checks who is calling itself: only a GitHub token that can publish to this repo (the one the submit form already asks for) gets an answer.
4. The site already points at `https://lwubsoddlmslmcxuobii.supabase.co/functions/v1/fetch-link`. To use another project, change `LINK_READER_URL` in [`lib/linkLookup.ts`](lib/linkLookup.ts) (or set `NEXT_PUBLIC_LINK_READER_URL` when building).

Tests for the helper and the sorting run on every push; to run them yourself with [Deno](https://deno.com):

```bash
FETCH_LINK_TEST=1 deno test --allow-env --allow-net --sloppy-imports tests/
```
