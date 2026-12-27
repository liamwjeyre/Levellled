# Levelled: secure multi-user pilot development
Status: proposed next stage. No production service or hosting expenditure approved yet.

## Build in order
1. Local verification and onboarding: replace operator-only CLI workflows with invitation-based, administrator-reviewed onboarding. Validate player age, guardian relationship, coaching and club assignments, professional identity and specialty; deny access until verified; log administrative actions. Adult (18+) consent belongs to the player. Add account recovery and access removal. No real personal information at this stage.
2. Secure infrastructure decision: select an EU-region deployment provider, managed relational database and identity service. Confirm budget, access owners, security and privacy contracts; create dev/staging only with fictional data. Keep GitHub Pages as a demo. Production data never enters the repository. Adopt migrations, backups, restore tests, TLS and secrets storage, no browser caching of sensitive records, protected audit retention and incident procedure.
3. Build end-to-end sport workflows: club registration and teams; coaches, players and linked guardians; calendar, fixtures, results, participation and Levelled Play, welfare history and consent review. Preserve all three age-based check-in tracks. No raw private notes or medical/welfare body map shown to coaches or clubs.
4. Medical professional desktop workflow: verified professionals, TOTP or managed MFA, player-specific and purpose-specific permissions, field-level scope, active consent with expiry and revocation. Desktop-only device signal detection is best effort, not hardware attestation. Test access denial after revocation, expired grants, disabled account and age transitions. Keep clinical portal read-only until approval for clinical record authoring.
5. Mobile delivery: responsive web/PWA first; package native iOS/Android clients for player, guardian, coach and club once the shared API is stabilised. No medical app access. Validate cross-device sessions and access control.
6. Controlled real-data pilot only after data protection impact assessment, privacy/legal review, child safety and consent design, safeguarding escalation with human monitoring, clinical review, accessibility and security testing. First test with fictional data; establish retention, deletion, user rights and support procedures.

## Decision needed prior to stage 2
- Hosting preference and monthly operating budget
- Who will own the infrastructure and approve verified accounts
- Whether Levelled starts with a single club pilot or multi-club programme
- Agreed privacy, safeguarding and professional verification review process

Until confirmed: local development only. No public sign-in, paid cloud service, or real data.
