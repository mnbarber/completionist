<p align="center">
  <img src="branding/banner-x-1500x500.png" alt="completionist: track, rate, review" width="100%" />
</p>

<p align="center">
  <strong>Track, rate, and review the movies, shows, anime, books, and games you finish.</strong><br />
  <a href="https://completionist.live">completionist.live</a> ·
  <a href="https://bsky.app/profile/completionist-app.bsky.social">Bluesky</a>
</p>

---

completionist is a cozy tracker for everything you finish, not just movies. Log what you watched, read, or played, rate it in half stars, write a review, follow friends, earn pixel-art badges, and watch your year fill up in your stats and yearly recap.

<p align="center">
  <img src="branding/screenshots/feed.png" alt="The home feed: posters friends recently finished, with star ratings, and what's popular on the site" width="49%" />
  <img src="branding/screenshots/profile.png" alt="A profile with five favorites and a sorted list of completed movies" width="49%" />
</p>


## Features

**Tracking**
- Movies, TV shows, anime, books, and games in one library, with Want, Currently, Completed, and Dropped lists
- Half-star ratings, reviews with spoiler tags, and rewatches / rereads / replays logged separately
- Finish dates that can be a day, a month, or just a year, for when you don't remember exactly
- Episode-by-episode tracking for shows, with a season grid and AniList season splitting for anime
- "Rate to finish" stars right on Want and Currently cards
- Sort any list by your rating, everyone's ratings, release date, or title
- Movie collections and game series progress tracking, yearly goals, tiered pixel-art badges, and a story-mode yearly recap

**Social**
- Follow friends and see what they finish on the home feed (plus public guest browsing for feeds, profiles, lists, and titles)
- "You may also know" and "Similar taste" suggestions
- Likes and emoji reactions on reviews, with notifications
- Release alerts for new seasons of shows you watch, new books from authors you read, new games in series you play, and upcoming titles on your Want list
- Custom lists (ranked or not, public or private) and a top-five favorites row on your profile

**Discovery**
- Browse trending, seasonal anime, and top-rated titles, with personal daily-rotated "For you" picks
- Detail pages with cast, Rotten Tomatoes / IMDb / Metacritic scores, collections/series, Steam achievements, and everyone's reviews
- Actor pages with their full filmography
- "Popular on completionist" from what people here are finishing

**Bring your history**
- Import from Letterboxd (movies) and Goodreads (books)
- **Plex sync**: things you finish on Plex show up as cards ready to rate, with episode stills and synopses
- **Hardcover sync**: sync your reading shelves, ratings, and read dates automatically
- **Steam sync**: track played games, view achievement grids, auto-complete 100% games, and get "Finished?" cards for games you put down

## Tech stack

| | |
|---|---|
| **Client** | Angular 22 (standalone components, signals), TypeScript, Vitest |
| **Server** | Node, Express 5, Mongoose, `node:test` |
| **Database** | MongoDB |
| **Auth** | Firebase Authentication (email/password and Google) |
| **Hosting** | Render |
| **Data** | TMDB, AniList, OMDb, Google Books, Open Library, Hardcover, RAWG, Steam |

## Running it locally

### What you'll need

- Node.js 22 or newer
- A MongoDB database (local, or a free MongoDB Atlas cluster)
- A Firebase project with Authentication turned on (Email/Password and Google)
- API keys for the data sources (all have free tiers; see below)

### 1. Install

```bash
git clone https://github.com/mnbarber/completionist.git
cd completionist
(cd server && npm install)
(cd client && npm install)
```

### 2. Configure the server

Create `server/.env`:

```bash
PORT=3000
CLIENT_ORIGIN=http://localhost:4200
MONGODB_URI=mongodb+srv://...

# Path to your Firebase service account JSON (Project settings → Service accounts)
FIREBASE_SERVICE_ACCOUNT=./serviceAccountKey.json

# Encrypts Plex and Hardcover tokens. Make one with:
#   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
TOKEN_ENCRYPTION_KEY=

TMDB_TOKEN=          # themoviedb.org → Settings → API → "API Read Access Token"
RAWG_KEY=            # rawg.io/apidocs
GOOGLE_BOOKS_KEY=    # Google Cloud console → Books API
HARDCOVER_TOKEN=     # hardcover.app → Settings → API
STEAM_API_KEY=       # steamcommunity.com/dev/apikey (for Steam sync & achievements)
OMDB_KEY=            # omdbapi.com (optional: outside scores are hidden without it)
```

`.env` and `serviceAccountKey.json` are git-ignored. Never commit them.

### 3. Configure the client

Put your Firebase web app's config in `client/src/app/firebase-config.ts`. In development the client talks to `http://localhost:3000` (see `client/src/environments/environment.development.ts`).

### 4. Run

In two terminals:

```bash
cd server && npm run dev     # API on http://localhost:3000, restarts on changes
```

```bash
cd client && npm start       # app on http://localhost:4200
```

### Tests

```bash
cd server && npm test
cd client && npx ng test --watch=false
```

## Project layout

```
client/            Angular app
  src/app/
    core/          auth, theme, toasts, tooltips, notifications, story mode
    services/      API clients, import parsers, and Plex/Hardcover/Steam sync
    shared/        reusable UI components and modals
    features/      routed pages (browse, library, details, badges, recap, ...)
    models/        TypeScript domain interfaces and pure helpers
  src/styles.css   theme colors (light and dark) and shared styles
server/            Express API
  routes/          one file per area (completions, reviews, feed, plex, steam, ...)
  models/          Mongoose schemas
  middleware/      auth, rate limiting, security headers, global error handler
  lib/             shared helpers (TMDB, RAWG, AniList, Plex/Hardcover/Steam sync, caching, ...)
  tests/           Node unit tests (`node --test`)
branding/          logo, social images, and the script that draws them
tools/             small scripts, like posting updates to Bluesky
```

Site-wide details (contact email, social links, the date on the legal pages) live in `client/src/app/site-config.ts`.

## Deploying

The site runs on Render as two services:

- **Server:** a Web Service from `server/` (`npm install`, then `npm start`), with the same environment variables as `server/.env`. Set `CLIENT_ORIGIN` to the site's address. Health checks can target `GET /health`.
- **Client:** a Static Site from `client/` (`npm install && npm run build`), publishing the build output, with a rewrite of all paths to `/index.html` so links like `/u/someone` work. The production API address is in `client/src/environments/environment.ts`.

## Credits

Movie and TV data from [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB. Anime charts and season metadata from [AniList](https://anilist.co). Book data from [Google Books](https://books.google.com) and [Open Library](https://openlibrary.org), and the bestseller chart from [Apple Books](https://books.apple.com). Book popularity from [Hardcover](https://hardcover.app). Game data from [RAWG](https://rawg.io) and achievements from [Steam](https://store.steampowered.com). Outside scores from [OMDb](https://www.omdbapi.com). Pixel font: [Silkscreen](https://fonts.google.com/specimen/Silkscreen) (SIL Open Font License).
