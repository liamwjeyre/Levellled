# Levellled

**Find your level. Find your game.**

Levellled is a community sports prototype that helps players find GAA, soccer and basketball sessions at their playing level, and lets clubs host sessions with a place, time and player capacity.

## Try the demo

[Open the GitHub Pages demo](https://liamwjeyre.github.io/Levellled/)

- Filter sessions by sport, skill level or venue/club.
- Join and leave games; the number of open spots updates immediately.
- Host a session: enter sport, club, venue, date, time, playing level, total player spots and players already confirmed.
- View your joined and hosted sessions in **My games**.
- Reset the demo to return to the fictional starting sessions.

## Run locally (Windows, macOS or Linux)

1. Clone the repository: `git clone https://github.com/liamwjeyre/Levellled.git`.
2. Open `Levellled/index.html` in a modern browser. No npm install, API keys, backend or build step is required.
3. For development, open the repository in a code editor. Optionally serve it locally with `python -m http.server 8000` from the repository folder, then open `http://localhost:8000`.

## Development workflow

The `main` branch contains the shareable demo and is the GitHub Pages publishing source (repository root). Create a separate branch for each feature or fix, test it locally, then open a pull request against `main`. Merged changes are picked up by Pages.

| File | Purpose |
| --- | --- |
| `index.html` | Self-contained responsive HTML, styles, demo data and browser interactions |
| `README.md` | Project overview, instructions and roadmap |

## Roadmap

- [ ] Separate the HTML, CSS and JavaScript into maintainable modules and establish automated tests.
- [ ] Add club and player accounts with secure authentication and role-based permissions.
- [ ] Add a shared database with server-side capacity checks and cancellation handling.
- [ ] Add location discovery, real club verification and skill-level preferences.
- [ ] Pilot with clubs, gather feedback and build the mobile experience.

## Prototype limitations

The displayed sessions and organisers are fictional. All changes are local to the visitor's browser; different visitors do not share bookings or data. No authentication, live club booking, payments or personal data collection is implemented. Do not enter real personal information. The demo is not a production booking system.
