# Levelled — authenticated local development

Stage 1 development of the real platform. The GitHub Pages demo stays available and unchanged. The source code is version controlled on the development branch; the running application and database remain local. **This build is not production-ready. Only fictional records are permitted.** It runs a real local API, database and accounts rather than the prototype's role-switcher and browser-local data.

## Start on Windows

Install Python 3.12+ (including the Python launcher) from python.org and Git. Clone the development branch, then open PowerShell in the repository folder:

    git clone --branch development/authenticated-platform https://github.com/liamwjeyre/Levellled.git
    cd Levellled

Double-click Setup-Levelled.cmd once to provision fictional invitations, then Run-Levelled.cmd to start the application. Open the local site and activate the accounts. Or use these commands:

    py -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r platform-requirements.txt
    .\.venv\Scripts\python.exe platform-server.py seed
    .\.venv\Scripts\python.exe platform-server.py serve

Open **http://127.0.0.1:8000** in Edge or Chrome. Do not use the GitHub Pages URL for authentication. Use the displayed one-time invitation for each fictional account, then activate with a password (minimum 12 characters). No fixed passwords. The development database is stored outside the repository in your home directory under .levelled-dev/platform.sqlite3. Set LEVELLED_DB to a different local file if you need a separate development environment. The seed command requires an empty database. Never commit the database, invitation codes, passwords, MFA secrets or actual player records.

For medical accounts the local operator sets up MFA by manually entering the generated Base32 MFA secret in an authenticator app as a time-based one-time-password account. Enter a current 6-digit code at activation. Wait for the next code before sign-in. Invitations are single-use and expire after 48 hours.

## Access model

| Role | Server-authorised scope |
|---|---|
| Player | Own schedule, playing time, welfare history and check-ins. Verified adult (18+) controls own medical grants. |
| Parent/guardian | Linked minor's records, subject to older player's pain-map privacy preference. Controls named professional consent for minors. Access to an adult child automatically stops. |
| Coach | Players, teams and fixtures the coach is assigned to; own-team minutes editing; only consented shared-check-in status, never raw mood, body map or free-text notes. |
| Club | Club's teams and coaches, aggregate team minutes and fixtures; no individual medical or welfare records. |
| Medical professional | Named, activated account with MFA and an active grant for a specific player and permitted categories. Desktop browser only; excludes mobile/tablet signals. Read-only medical data in this milestone. |

Sports massage therapists, physiotherapists, doctors and musculoskeletal specialists have different server-defined category allowlists. A consent grant is explicitly limited by named professional, player, categories and expiry (1–90 days); revocation immediately blocks future API reads. Consent must still be valid at time of access, including the grantor's guardian or adult status. A professional cannot access the raw private note or mood. An athlete's additional check-in sharing choice controls body maps; the Buddy Check is guardian-only for body details in this milestone. Audit events record account activation, sign-ins, reads, changes, consent grants and revocations, without raw check-in answers.

Medical access requires a desktop OS/browser signal and a separate front-end device signal on each API request, plus TOTP at sign-in. Browser signals are spoofable and not proof of hardware. This blocks typical phone/tablet access, not a determined device spoof or a desktop-mode browser that impersonates a PC. Strong enforcement would require device enrollment or attestation. Medical data is not cached; the UI revalidates periodically and clears records when switching away. A grant cannot retract information already viewed.

## Local operator

The operator must verify identity, age/guardianship, club role/team assignments and medical professional credentials **before** provisioning real accounts in a future production environment. This milestone treats the local operator as trusted; it does not verify identities itself. No self-assigned privileges or public registration.

    python platform-server.py invite player child@example.invalid "Fictional Child" --dob 2014-06-01
    python platform-server.py invite guardian guardian@example.invalid "Fictional Guardian"
    python platform-server.py invite coach coach@example.invalid "Fictional Coach"
    python platform-server.py invite club club@example.invalid "Fictional Club Manager"
    python platform-server.py invite medical physio@example.invalid "Fictional Physio" --professional physio
    python platform-server.py club "Fictional Club"
    python platform-server.py team CLUB_ID "U14 Soccer" Soccer
    python platform-server.py link guardian GUARDIAN_USER_ID PLAYER_ID
    python platform-server.py link coach COACH_USER_ID TEAM_ID
    python platform-server.py link club CLUB_USER_ID CLUB_ID
    python platform-server.py link roster PLAYER_ID TEAM_ID
    python platform-server.py audit

Use the IDs printed by the corresponding commands. To remove an assignment, use unlink with the same arguments; to deactivate an account and revoke sessions use disable USER_ID. The club and coach can add fixtures; the coach can record minutes for registered players. The player can complete the three retained welfare tracks, automatically assigned by age. The progress/confirmation UI does not punish missed check-ins. Advanced physiological triage, automated participation flags and private safeguarding routing are disabled until expert review, staffed response and delivery can be implemented. No support messages are sent. The user-facing clinical category screens show available data; no clinical record authoring, uploads, results editing, bookings, rotation, or invitations via email are implemented here. Those features remain in the static demo or the development backlog.

## Tests

    .\.venv\Scripts\python.exe platform-test.py

Or run python platform-test.py. Integration suite covers authentication/CSRF, cross-player/club/team access denials, scoped minute entry, raw-welfare exclusion, professional allowlists, MFA and mobile rejection, adult consent, expired/revoked grants, age transitions, removed guardians and audit events. Temporary fictional databases are deleted. For optional browser test install Playwright and its Chromium binary, then run python platform-ui-test.py; this browser test has not been completed in the build environment.

## Platform direction and launch gates

1. Preserve existing visual identity and responsive browser experience. Players, guardians, coaches and clubs will receive the mobile installable app plus desktop web client; medical access remains desktop web only. A web app manifest is present, but installability and native iOS/Android clients still require HTTPS and testing/packaging. Local server currently binds to loopback only; separate users on other devices cannot connect until approved hosted development infrastructure is arranged.
2. Select an Ireland/EU-hosted backend and relational database after agreeing operating costs, contractual terms and privacy/security requirements. GitHub is source/version control, not a database or auth server. Keep Pages strictly fictional. Production needs a managed identity provider (MFA, account recovery, email/invite verification), secure HTTPS-only cookies, throttling, encrypted/more robust database and secret storage, encrypted backups/restores and deployment monitoring. Local SQLite, scrypt passwords, TOTP and audit logging are development implementations, not production accreditation.
3. Establish trusted account/guardian/professional verification, club/team onboarding and removal workflows; restricted professional account approval, consent language and purpose/field-specific grant review, user data rights, retention and deletion, audit retention and administrator oversight. Add immutable or externally protected audit logs and a security review with adversarial and multi-device testing.
4. Ireland/EU privacy: assess controller/processor roles, lawful bases and special-category health processing, child protections and age-appropriate notices. Complete a Data Protection Impact Assessment (DPIA) and safeguarding design before handling any actual children's data; have appropriate privacy and clinical/safeguarding professionals review. Consent feature alone does not establish GDPR compliance. See Irish DPC: https://www.dataprotection.ie/en/organisations/know-your-obligations/data-protection-impact-assessments and https://www.dataprotection.ie/en/dpc-guidance/fundamentals-child-oriented-approach-data-processing.
5. Connect shared scheduling, results, participation and Levelled Play, and the complete welfare/safeguarding pathway. Validate data and clinical rules; establish an appropriate human response route before activating private support. Conduct integration, mobile, accessibility, load and security testing. Only then authorise a controlled pilot with real users and records.

No real athlete information should be entered, shared via GitHub, or migrated to this development database.
