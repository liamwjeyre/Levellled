# Levelled — public club sandbox

**Open the no-login demo:** https://liamwjeyre.github.io/Levellled/

Explore three fictional GAA, soccer and basketball clubs, nine numbered players and 26 selectable role views. Use **Switch view** to try player, parent/guardian, coach, club administrator or medical professional. Use **Reset demo** to restore the initial examples. All actions run locally in the visitor’s browser. No sign-in, signup, shared server, actual medical records, payments, or support notifications are provided. Do not enter real information.

Data changes persist only in that browser where storage is available and can be reset. Role filtering and desktop-only medical access in this public sandbox illustrate the workflows, not real authentication or enforced system security. The separate authenticated development branch remains unchanged and is not published by GitHub Pages.

To test the sandbox model locally: `node test-demo.cjs`. Use `python -m http.server 8000` and open `http://localhost:8000` to explore the UI. The former visual prototype remains available at [classic-demo.html](https://liamwjeyre.github.io/Levellled/classic-demo.html) and the original standalone Play demo at [play.html](https://liamwjeyre.github.io/Levellled/play.html).

---

## Classic prototype documentation

**One athlete. Many sports. Levelled.**

[Open the classic phone demo](https://liamwjeyre.github.io/Levellled/classic-demo.html)  
[Open the Levelled Play demo](https://liamwjeyre.github.io/Levellled/play.html)

This version recreates the user's Levelled reference workspace design and keeps the separate Play booking prototype. It is a static, fictional-data demonstration for Windows, iPhone, Android and modern browsers, not a production platform.

## Demo walkthrough

1. Open the dashboard and use the role selector to explore Guardian, Athlete, Coach, Club Reporter, Health Professional and Safeguarding Lead.
2. On the Guardian or Athlete home screen, choose **Start check-in** or **Welfare**. Choose an age track.
   - **The Buddy Check (7–10):** five visual steps; energy/sleep, activities, body map, fun/feelings, optional grown-up note and readout.
   - **The Quick Pulse (11–13):** five compact steps; energy/sleep, activity/minutes/effort, body map, headspace, optional note and privacy routing.
   - **The Athlete Pulse (14+):** four steps; readiness sliders (14-day baseline where available), planned or additional sessions and perceived effort, pain and confidence, privacy and optional support request.
3. Save a fictional check-in, then review the history. The coach view shows only the latest consented participation status and load flag; no raw mood, pain-map or note text. A skipped check-in is neutral.
4. In Guardian → Privacy, create a time-limited, sport-scoped demo grant. Switch to Health Professional and select the professional type. A physiotherapist can only see the pain map/trend when the athlete consents and the guardian grants all-sports access. Other professionals see only their role-specific granted fields. Revoke the grant to remove the view.
5. The private support request creates an entry in the fictional safeguarding view. It is not a real alert or message.
6. Explore Play for open sessions, hosting and player capacity. The Play data is separate from the dashboard's fictional fixture calendar.

## Run locally

Clone the repository: `git clone https://github.com/liamwjeyre/Levellled.git`. From the repository directory open `index.html` in a modern browser, or use `python -m http.server 8000` and visit `http://localhost:8000`. No dependency installation or API keys are needed.

## Project files

| File | Purpose |
| --- | --- |
| `index.html` | Responsive workspace shell and navigation |
| `styles.css` | Dark interface inspired by the established Levelled design |
| `app.js` | Roles, fictional fixtures, playing time, rotation, local privacy and support views |
| `welfare.js` | Three age-specific welfare check-in wizards, visibility routing and illustrative participation summary |
| `levelled-logo.jpg` | Existing Levelled branding asset |
| `play.html` | Retained GAA, soccer and basketball hosting and joining demo |
| `test-welfare.cjs` | Node smoke tests for the demo's role routing and participation summaries |

Run the smoke tests with `node test-welfare.cjs`.

## Important limitations

The prototype stores fictional information in local browser storage, separately per visitor. **Do not enter real personal data or health records.** Role switching, grants, audit history and escalation are local simulations, not server-enforced authentication, real audit records, real notifications or medical decisions. The severity/status rules are illustrative and require clinical/safeguarding approval before production. No voice recording is collected; the Buddy Check supports optional browser voice readout and a fictional text message. No diagnostic advice or medical clearance is provided.

## Development

GitHub Pages publishes the root of `main`. Use a feature branch for each change, test locally, and open a pull request before merging. Next steps: secure real sign-in; shared database and server-enforced least-privilege permissions; properly designed consent, retention and audit controls; approved escalation workflows; validated clinical rules; shared fixture/booking data; accessibility and device testing; mobile app packaging.

