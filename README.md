# MKWorld Lounge Stats

Stats for Mario Kart World Lounge players: look someone up, follow their MMR over time, or compare players side by side.

**[Open the site](https://mkw-lounge-stats.vercel.app/)**

## What's on it

- **Player profiles:** MMR history, recent events, partners, and performance by format and tier
- **Compare:** up to four players at once
- **Leaderboard:** search and filter by MMR
- **Records:** top scores for each format and tier
- **Stats:** figures for the whole ladder

The data comes from the [MKCentral Lounge](https://lounge.mkcentral.com/) API. There's no database. An Express server fetches the data, caches it and passes it to a React frontend.

## Run it locally

You need Node.js 20 or newer.

```bash
git clone https://github.com/Mints1104/MKWLoungeStats.git
cd MKWLoungeStats
npm install
npm install --prefix frontend
```

Start the server and the frontend in separate terminals:

```bash
npm run dev
npm run dev --prefix frontend
```

Then open `http://localhost:5173`. The API runs on port 3000.

## API

| Route | Returns |
|---|---|
| `/api/player/details/:name` | A player's stats and match history |
| `/api/player/leaderboard/:name` | A player's leaderboard entry |
| `/api/player/id/:id` | The name for a player ID |
| `/api/player/stats` | Stats for the whole ladder |
| `/api/players/compare?names=a,b` | One to four players |
| `/api/leaderboard` | A leaderboard page. Accepts `skip`, `pageSize` (up to 100), `minMmr`, `maxMmr`, `search` and `sortBy` |
| `/api/table/:tableid` | One event's results |
| `/api/records` | Top scores by format and tier |

Most responses are cached for one or two minutes. Records for the current season are cached for 30 minutes because they're built from every table in it. Each IP address can make 100 requests every 15 minutes.

## Tests

```bash
npm test                          # server
npm test --prefix frontend        # frontend
npm run lint --prefix frontend
```

GitHub Actions runs these and a production build on every pull request and every push to `main`. Vercel handles deployment.

---

An unofficial fan project, not affiliated with Nintendo or MKCentral.
