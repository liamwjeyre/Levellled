# Club testing walkthrough (fictional data)

## Set up the first club

The demo host opens the authenticated pilot inside a private GitHub Codespace or on their local computer. In the terminal, run:

    python platform-server.py pilot-club "Example GAA Club"
    python platform-server.py pilot-medical physio
    python platform-server.py serve

The printed values contain private one-time activation codes. Medical accounts also receive a TOTP enrollment secret. Do not commit or post any of these. To test multiple clubs, provision a separate club admin with a separate club name. Use entirely fictional player scenarios.

1. **Club admin**: Activate the first club invitation. In Home, create a GAA U12 team, a soccer U14 team and/or a basketball team. Invite a coach for one team. The club can also assign an existing coach to additional teams in that club.
2. **Coach**: Open the invitation in the Activate account page, set a password, then sign in using the provided code. Add a numbered player in their assigned team, select age band, then copy the invitation securely. Choose 11–13 for Quick Pulse or 7–10 / 14–17 / 18+ for the other tracks. Under Manage, invite the parent/guardian of a minor. The coach's outside mapping is not part of Levelled. No real identifiers are needed. Reissue unused invites if lost.
3. **Player**: Activate the one-time invitation and sign in using the generated account code. Only their own player number and data appear. Submit a fictional welfare check with structured responses. No names, exact birth dates or free-text notes are collected.
4. **Guardian**: Activate the child's linked guardian account. Review the child's welfare and fixtures. To link another numbered child, ask the relevant coach to create a guardian-link code and accept it in your signed-in guardian view. Adult players, rather than guardians, grant their own medical access.
5. **Medical professional**: Enroll the operator-issued MFA secret in an authenticator app as a time-based code. Activate on desktop; wait for next MFA code before sign-in. Initially there is no player access. Guardian (or adult player) grants access to the professional's account code and selected data categories, and sets expiry. For a test with Quick/Athlete Pulse, allow the relevant body-map sharing option on the player screen. Verify that only allowed fields appear. Revoke the grant: the next server read is denied. Test phone rejection in a real mobile browser; device checks are best effort.
6. **Multiple sports**: In guardian/adult Privacy, create a team join code. Give the code to a second coach who has an assigned team. The second coach uses Join existing player. The athlete's number and account stay the same; team schedules and participation are combined on the player view without exposing raw welfare to the new coach.
7. **Fixtures and results**: A coach or club creates a fixture. The coach enters minutes for a numbered player and either records a result. The player and guardian see their own participation and result; club sees its own team aggregate. Try a second club to check it cannot see the first club's teams or data.
8. **Levelled Play**: Create a future Social game with two slots in an assigned team. Add eligible test players. Join the session as players or guardians; check the shared capacity. A third booking is rejected until someone leaves. Coach sees booked player numbers, club only the count. Cancel and check participant view.
9. **Session isolation**: Use different browser profiles or sign out between roles. Confirm that another role cannot see an unrelated player, grant access, or change another team's fixture. Operator can inspect the audit using the terminal.

## Important limits

- Only fictional player identities and simulated welfare/medical details. Real number-to-name mappings and real athlete welfare values are still personal data when linkable to people; do not test with those until privacy/security/safeguarding approval.
- The pilot uses a temporary development database within the chosen local instance or Codespace. A private Codespace link is accessible to its owner; a separate Codespace starts a different database. Public external testing/always-on hosting has not been enabled.
- No native app packaging, actual clinical alerts, verified credential service or clinical record uploads yet. Test the web application and role-based workflows, not emergency support or medical diagnosis.
