# Levelled — numbered-player club pilot

**Development for club demonstrations and fictional test records only.** GitHub stores source code and version history. Do not commit any database, invitation, secret, participant mapping or actual athlete information. The GitHub Pages demo on main remains unchanged; it is not the authenticated pilot.

## Run entirely from GitHub using Codespaces

The development branch contains a root .devcontainer.json that installs the Python dependencies and forwards port 8000 privately by default. This is GitHub's development environment, not production hosting.

1. Open the development branch: https://github.com/liamwjeyre/Levellled/tree/development/authenticated-platform
2. Select Code → Codespaces → Create codespace on development/authenticated-platform. Check your GitHub Codespaces included usage and any billing limits before creating a codespace.
3. In the Codespace terminal, create an initial club account:

       python platform-server.py pilot-club "Example Club"

   Alternatively, create a ready-made set of six fictional users using `python platform-server.py seed` (requires an empty pilot database). Do not share the terminal output outside the intended tester: it contains one-time invitations and, for medical accounts, an MFA enrollment secret.

4. Start the server:

       python platform-server.py serve

5. Open port 8000 via the Ports tab. It remains **private to the Codespace owner by default**. The HTTPS forwarded origin is derived from the Codespace environment. Use the private web app link, not GitHub Pages. Activate using the operator-issued invitation and create your own password.
6. For another club, repeat the pilot-club command. Clubs on the same instance are separated by server-enforced assignments. See PILOT-WALKTHROUGH.md for detailed tests.

A private forwarded port is accessible only to the Codespace owner. Each independently created Codespace has its own database. For club demonstrations, use the owner's private Codespace and switch between Levelled accounts or run separate club-owned Codespaces (subject to each account's quota and availability); do not change port visibility or share real data. A shared multi-device external test would need separately approved access/pilot infrastructure. A publicly forwarded port would be internet-accessible, is temporary, and must not be used for real player or health information. No public port or paid hosting is automatically created by this source configuration. Codespaces may suspend, stop or be deleted; it is not an always-on server or durable production data store.

GitHub port documentation: https://docs.github.com/en/codespaces/developing-in-a-codespace/forwarding-ports-in-your-codespace

## Run on Windows

Install Python 3.12+ (including the Python launcher) from python.org and Git:

    git clone --branch development/authenticated-platform https://github.com/liamwjeyre/Levellled.git
    cd Levellled

Double-click Setup-Levelled.cmd once to provision six fictional accounts, then Run-Levelled.cmd to start the application. Or:

    py -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r platform-requirements.txt
    .\.venv\Scripts\python.exe platform-server.py pilot-club "Example Club"
    .\.venv\Scripts\python.exe platform-server.py serve

Open http://127.0.0.1:8000. The database is stored outside the repository in your home directory in .levelled-dev/pilot.sqlite3. Set LEVELLED_DB to a new local file for a separate test. The pilot refuses to migrate the prior schema containing names and birth dates. It starts with a new database; old local demo data is not deleted or uploaded. Do not use any actual player information.

## Identity rules

A coach generates a random eight-digit number when making a player in a team. Levelled stores the generated number, a generated player login (P followed by the number), age band (7–10, 11–13, 14–17, 18+), opaque internal key and password hash. No player name, player email, exact birthday, identity document, address or name-to-number mapping is requested or stored by the numbered-player setup. The relationship between a number and any actual person would remain off-platform, controlled by the club/coach; for this test use fictional people and fictional welfare values. The number is not a password. Activation uses a private, cryptographically generated single-use invitation, and sign-in requires a password.

Age band is assigned by the coach for the fictional setup, not automatically verified. Because exact date of birth is not stored, the trusted operator must review and update age bands as needed, including transition to 18+. At 18+ guardian access and prior guardian-created grants are no longer valid. Hold all real identity/age verification and safeguarding workflows for production approval.

Free-text welfare notes are disabled in this pilot to reduce the risk of identifying information. Only validated structured choices are saved. Team and fixture names and venue labels still permit text: do not put any real player names or private addresses there. Numbering is pseudonymisation if the coach can link the number to a real person, not anonymisation. Irish DPC: https://www.dataprotection.ie/en/dpc-guidance/anonymisation-pseudonymisation.

## Roles and workflows

| Role | Scope and actions |
|---|---|
| Player | Own numbered profile, own team fixtures/results/minutes, Levelled Play bookings, assigned welfare track; adult player grants/revokes medical access and generates a one-time cross-team join code. |
| Parent/guardian | Linked minor's records, subject to older player's pain-map privacy choice. Accept a coach-issued link code for an additional child; book/leave eligible Play sessions for linked child; approve professional access and new-team join codes. |
| Coach | Assigned teams and numbered squads; create numbered players and pending guardian accounts; invite existing guardian to confirm a new link; create results/fixtures, enter match minutes; host Play and review booked player numbers; enroll an existing player with an adult/guardian-approved code. No raw welfare or medical details. |
| Club | Assigned club(s) only; create teams; invite a coach or assign existing club coach to another team; create fixtures/results/Play sessions; view coaches, roster count, aggregate minutes and slot totals. No individual player records. |
| Medical professional | Operator-approved specialty account, MFA, desktop-browser checks, active player-specific consent and category allowlist. Read-only data. No player names, private notes or raw mood. |

All accounts use unique login and password; activation codes expire after 48 hours and are hashed at rest. The coach/club can reissue an unactivated invite only within team scope; previous codes are invalidated. Existing guardian links require acceptance by that signed-in guardian. Cross-team enrolment is single-use, consented by guardian or adult player; the new coach only sees their roster and shared status. Removing a roster entry blocks the coach's access, cancels that team's bookings, and retains the player's recorded minutes on their own profile.

Medical access is desktop web only: browser/mobile hints plus a device signal are checked at sign-in and on every request. This is best-effort, not hardware attestation. MFA uses TOTP; the operator manually shares the generated enrollment secret via an approved private route. Medical grants require an activated professional account code, a relevant category selection and 1–90 day expiry. Revocation and loss of valid guardian status block future reads. Read logs and changes are audited; the local audit is not tamper-proof. No clinical authoring, diagnostic judgement, automated welfare participation flags, private support alerts or live clinical escalation are enabled. Body-map and related values are fictional test inputs.

Levelled Play uses server-backed, capacity-limited sessions for assigned teams. A coach or club can select a session type, venue, date/time, duration and capacity. A player or guardian can join or leave eligible sessions and the booking count is shared. Only coaches see assigned booked player numbers; clubs see counts. No public marketplace, payment, real-world booking or selection decisions.

## Operator commands

    python platform-server.py pilot-club "Example Club"
    python platform-server.py pilot-medical physio
    python platform-server.py pilot-medical doctor
    python platform-server.py pilot-medical massage
    python platform-server.py pilot-medical msk
    python platform-server.py review-age-band PLAYER_NUMBER 18+
    python platform-server.py disable USER_ID
    python platform-server.py audit

Only the trusted pilot operator creates the initial club and professional accounts. The club and coach handle their actual setup in the web interface. Players and guardians never choose their own permissions. The operator must verify identity and relationships offline before any future production accounts are provisioned; this fictional pilot does not perform legal/identity verification or email delivery. Do not paste the printed invitation or TOTP secret into GitHub, issues or shared logs.

## Tests

    python platform-test.py
    node --check platform.js
    node --check platform-welfare.js

Twelve API integration tests passed locally, covering club setup, team/player isolation, no name/birth-date collection, invitation reissue, multi-team consent, guardian acceptance, all welfare tracks, no arbitrary free text, medical authorization and MFA/mobile denial, shared Play capacity, results, age-band transitions and revocation. Test databases are temporary and deleted. An optional Chromium UI smoke test can be run with Playwright:

    python -m pip install playwright
    python -m playwright install chromium
    python platform-ui-test.py

The browser smoke test is provided but was not run successfully in the previous local environment because a browser binary was unavailable. The Codespaces configuration is provided but a live Codespace has not been started or verified for this branch. Production hosting and native mobile builds are not deployed.
