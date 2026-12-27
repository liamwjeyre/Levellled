# Levelled club pilot: current stage and next steps

## Implemented in this development milestone
- Numbered players without player names, emails, exact DOB or online identity mapping.
- Club admin → team → coach invitations → numbered roster → player and linked guardian accounts.
- Guardian/adult consent for one-time cross-team joining and professional grants.
- Fixture/result/playing-time and Levelled Play capacity workflows backed by shared server storage.
- Structured welfare tracks with no private free text, field-limited medical access and audit events.
- Codespaces configuration and local setup; twelve integration tests covering role isolation and shared flows.

## Before external testing with multiple independently connected testers
1. Confirm GitHub Codespaces usage and operating model. Private owner-only Codespace for demonstration is the recommended first step. For independent testers with one shared database, choose a separately approved restricted test host or organisation access; do not expose any real records.
2. Run the browser walkthrough and test on phones and desktop, including medical device restrictions. Collect feedback on fictional workflow scenarios and missing sports features.
3. Build verified account recovery and professional credential/guardianship review workflows, managed authentication and verified device policy if stronger medical desktop enforcement is needed; adult-age transition handling; safeguarding and consent review.
4. Select appropriate EU-region production infrastructure and privacy/security contracts. Managed database, backup/restore, encryption, immutable audit, HTTPS and data rights/retention. GitHub only stores source, never secrets or athlete records. Complete privacy impact/security/safeguarding and clinical reviews before real athlete data.
5. Package iOS and Android clients for athletes, guardians, coaches and clubs after shared API and web workflows have been tested. Medical stays desktop only.

No public production service or hosting expenditure approved yet. Codespaces is development tooling, not production hosting.
