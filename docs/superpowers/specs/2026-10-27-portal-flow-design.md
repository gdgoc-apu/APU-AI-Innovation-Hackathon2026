# Portal flow design

Approved scope: improve the whole portal journey with visible stages, Google as the primary sign-in option, a dedicated email-link confirmation, and a clear next action after joining a team.

Flow: sign in, set up team, prepare entry, submitted. Keep the white surfaces, DM Sans typography, blue accents, and existing rounded controls. The portal header prioritizes event information and the team workspace. Event registration remains a separate process.

Sign-in: show one main Google action and an email alternative. After requesting an email link, show the recipient, same-browser guidance, resend cooldown, change-email action, and a route back to sign-in options. Keep a captured invite through authentication and explain that joining still requires confirmation.

Workspace: show one current stage. Separate Project and Team views while keeping both mounted so unsaved fields and selected files survive switching. Prefill the participant display name from profile data, without using profile metadata for authorization. Members can view saved work and refresh updates. Organisers retain their separate review route and access restrictions.

Submission: validate final requirements, show a project/team/challenge/deck review, allow returning to editing, then require an explicit final confirmation. Update the submitted receipt and team lock in place without reloading the workspace. Move keyboard focus to the review and confirmation at the appropriate transition. Preserve existing backend policies, data ownership, upload validation, and dirty-state warnings.

Validation: mocked browser coverage for email error/recovery, resend cooldown, team create/join, invitation generation, draft preservation between views, draft save, review/back, final submission, membership lock, sign-out, organiser-access recovery, and mobile overflow. Live OAuth and delivery require a configured provider and are not exercised by mocked tests.

Account-entry refinement: explain that participants use the same Google/email actions to sign in or create an account. Participant email links explicitly allow account creation; organiser email links require an existing account. Remove the introductory page block and signed-out progress strip so the form appears sooner. Keep sign-in visible outside the mobile menu, display Workspace for an active session, and provide Escape/outside-click/focus-out menu dismissal. Use a short mobile chapter wordmark and retain the registration form in a separate new-tab action.
