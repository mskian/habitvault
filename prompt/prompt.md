# HabitVault · Build from scratch

Build HabitVault from scratch as a complete, private habit and fitness tracker for one owner. Start with an empty project and use this prompt as the full specification. Create the interface, server, database, tests and documentation. Make it easy to run locally, in Docker or on a self-hosted server with optional remote access. Complete and verify the working application. Do not add comments to source code.

Write the interface and setup guide in simple English. Explain technical terms when they first appear. Use only fictional examples and placeholders.

## A. Audience and ownership

One person self-hosts this app and uses it across phones and computers. Each friend deploys an independent copy with their own secrets and database. There is no public registration after setup, public profile, leaderboard, social sharing, advertising or telemetry.

A typical day should take only a few taps. Someone who walks and reads can enable walking, turn off running and cycling, set a reading target of 20 pages, enter 12 pages at lunch and update it to 20 later. Show 20 pages for that day without adding the earlier 12 again. Keep this example out of the live database.

## B. Technology

Use a supported Node.js LTS release with built-in node:sqlite. Use pnpm, strict TypeScript, React, Vite, Tailwind CSS, Lucide React, TanStack Router, TanStack Query, Zod and Better Auth. Use mutually compatible stable releases, commit a reproducible lockfile and match the runtime in development and Docker. Avoid external native SQLite bindings. Use Better Auth for passwords and sessions and SQLite for storage. Keep validation and calculation rules shared where practical.

## C. Design

Use local Google Sans variable weights 400–700 with a system fallback. Provide system, light and dark themes. Apply the selected theme before the first paint. Use emerald accents, rounded cards, restrained shadows, readable secondary text and tabular numbers. Use icons with accessible names. Design for widths from 320 px through large desktop screens. Keep labels visible, error messages next to their fields, and action buttons easy to reach with a thumb.

Allow long habit names, units, account labels, chart details and notices to wrap over multiple lines, even without spaces. Never replace text with three dots, crop it or clamp the number of lines. Make each card expand with its contents. Stack controls when space runs out. Reserve space below the last item for bottom navigation and device safe areas. Keep horizontal scrolling inside charts only. Use local font files with redistribution rights.

Use Tailwind-styled inline feedback instead of native browser validation bubbles. Show a specific correction near the field, such as “Enter a whole number between 500 and 100,000.” Link it to the input and focus the first invalid field. Announce errors and save results to screen readers. Keep the entered values.

Across every screen, automatically dismiss temporary success, saved, information and error messages after 2.5 seconds without navigation. Restart the timer on each new event, even if the wording repeats. Cancel old timers when a message changes or the page closes. Keep instructions, invalid field state, unsaved changes, offline status and retry controls available while relevant. Dismissing a message must never mark a failed save as successful.

## D. Navigation

Provide routes for initial owner setup, login, dashboard, habits, goals, analytics and settings. Guard private routes and enforce authorization again on every server request. Include responsive navigation, active route indicators, sign out, a retryable error boundary and accessible loading states. Clear private cached data on logout.

Use Today, Habits, Goals, Insights and Settings as the main destinations. Use a bottom bar on phones and tablets and a header menu where it fits on desktops. Support keyboard navigation, visible focus, accessible dialog names, Escape to cancel and focus restoration after closing dialogs.

Installable web app

Add an Install app button on Today. Keep the browser’s native installation banner available. Capture beforeinstallprompt without cancelling it. Call prompt() only on a user click, consume each event once and discard stale events after dismissal or installation. Hide the button after installation and in standalone mode. When native prompting is unavailable, offer clear browser menu instructions, including Safari’s Share → Add to Home Screen, or a bookmark fallback.

Provide a web manifest with a stable ID, root scope and start URL, standalone display, theme and background colors, name and description. Design a crisp shield and checkmark icon. Supply separate standard and maskable PNGs at 192 and 512 pixels with mask-safe padding. Include a 180-pixel Apple touch icon, small PNGs, SVG and multi-size ICO favicon. Link the icons, manifest, theme color and meta description in index.html. Serve the manifest with its correct MIME type and restrict workers and manifests to the same origin.

Register the production service worker only in a secure context after sign-in. Cache only a self-contained, generic offline page. For same-origin GET document navigations without a query on /, /goals, /habits, /analytics and /settings, use the network and show the offline page only on network failure. Pass HTTP errors through. Bypass all other requests, including setup, login, API, session, tokens, exports and writes. Never store private responses or replay writes. Remove only obsolete HabitVault offline caches.

If a connection drops while editing, keep the current form mounted and show a dismissible offline notice. Preserve unsaved edits. Provide a Try again link on the offline page. Explain that the first online visit must finish worker installation before offline fallback works.

## E. First run

Keep the service private until setup is complete. Collect username, email, password and confirmation. Require a 3–30 character username using letters, numbers, dots, underscores and hyphens. Validate email and require 12–128 password characters with upper and lower case letters and a number. Never log credentials. Create exactly one owner using an application lock, a second check after asynchronous reads and database enforcement. On a failed automatic sign-in, take the owner to login without creating another account.

## F. Sessions

Use Better Auth with its established password storage and server-side session handling. Sign in with username, email and password. Return generic authentication failures. Use secure, HTTP-only session cookies over HTTPS. Check current owner and session records on protected requests. Disable cookie session caching. Provide a device list with masked IPs and options to revoke another session or all other sessions. Include a local password reset CLI that verifies the owner email and invalidates sessions. Never ship a default production password or secret.

Username and email identify the same owner. Do not call this multi-factor authentication. Use appropriate SameSite cookie settings, session expiry and immediate revocation. Keep password recovery restricted to the server operator with a hidden input prompt. Never put a password in a command argument or on the login page.

## G. Daily dashboard

Show the selected day, steps against the goal, remaining steps, daily distance, rolling seven-day distance, active habits completed, wake and sleep streaks and routine times. Explain the progress score and show the numerator and denominator. Include only enabled sports with nonzero targets in the sport portion of that score. Use quick increments, editable numeric values and clearly distinct saving, saved, unsaved and failed states. Keep step counts independent of distance.

Show a prominent steps ring, daily score, enabled activity cards, routine switches and custom habit check-ins. Count one check each for the steps goal, each enabled sport with a positive goal, morning routine, night routine and each active habit. Count a numeric habit when its value reaches the target. Show completed checks divided by eligible checks. Keep the weekly target separate.

Calculate with original values. Round only for display. Cap visual progress at 100% while retaining the actual amount. For an incomplete goal never round up to 100%. Remaining amount is the larger of zero and target minus actual. For a paused target show a clear inactive state. Avoid invalid numbers or infinite percentages.

Always show units. Use 12.5K steps for 12,500 steps and 3.25 km for a short walk. Make exact values available by touch and keyboard as well as mouse. When rounding would make progress and goal look equal, show exact values. At 7,999 of 8,000 steps, show 99% and “1 step to go”. Keep form fields unabridged. Never convert steps into kilometres automatically.

## H. Calendar and time

Read a validated IANA timezone from TZ, defaulting to UTC. Expose the effective timezone to the client and use it for today, streaks, report boundaries, exports and time shortcuts. Display the chosen zone. Do not rely on the container clock alone. Store dates as YYYY-MM-DD and times as HH:mm. Build a Tailwind calendar dialog with month, year, weekday headings, valid days, today shortcut, selected state and cancel. Include previous and next day controls. Restrict dates to real dates in 2020–2100. Use a 12-hour picker with hour 1–12, minute 00–59 and AM/PM. Verify noon, midnight and cancellation. Include current local time shortcuts for actual wake and sleep logs.

Use one calendar timezone consistently on client and server. Document how another installation can choose its own timezone. Use calendar-day arithmetic so a date never shifts when viewed from another device.

## I. Goals layout

Group daily steps and seven-day distance in one section, sports in a second and wake and bedtime in a third. Show units inside numeric fields with enough padding. Show enabled sport count and explain how switches affect totals. Keep Save goals and Discard visible on mobile. Do not replace an unsaved draft with background query results. Use a loading state before enabling edits. Disable duplicate submissions and keep edits after a network failure. Refresh goals, daily summaries and analytics after saving.

## J. Sport switches

Use native buttons with role switch, aria-checked, an accessible sport name and aria-controls. Provide a rounded track, sliding thumb, visible non-color state cue, keyboard focus, Enter and Space activation and reduced-motion support. Keep at least 44 px of touch height. Store walking as bit 1, running as 2 and cycling as 4. Default to 7. Support every combination including 0 for steps only. Switching off a sport disables its target input and removes it from dashboard cards, progress and aggregated analytics for all dates. Keep raw logs and valid targets. Restore the saved target if the draft is invalid when disabled. If every sport is off, disable the weekly target, preserve its value and keep steps, habits and routines active. Re-enable without data loss.

## K. Validation

Start with 8,000 steps, 5 km walking, 3 km running, 10 km cycling, 40 km weekly, wake at 6 AM and sleep at 10:30 PM. Steps must be integers from 500 to 100,000. Daily walk and run targets allow 0–100 km each, cycling 0–300 km and weekly 0–1,000 km. Allow at most two decimal places. Zero pauses the corresponding target without excluding the sport from totals. Reject blanks, negatives, excessive precision, invalid times, unknown properties, out-of-range masks and numbers sent as strings in the goals API. Provide field-level help, focus the first invalid input and never silently clamp a target. An overnight routine is valid.

## L. Daily logs

Accept 0–250,000 whole steps, walking and running up to 200 km each, cycling up to 500 km and wake/sleep flags with optional times. Preserve excluded metrics when saving other values. Keep daily data keyed by owner and date. Confirm destructive clearing and clearly describe its scope. Refresh related charts and streaks after changes.

## M. Custom habits

Create, edit, archive, restore and permanently delete habits. Provide starter packs without duplicating active names. Support fitness, routine, health, mind and custom categories with colors. Use yes/no completion or a numeric target of 0.1–100,000, a name up to 80 characters and an optional unit up to 20 characters. Provide examples, visible labels and validation. Recalculate completion transactionally after changing targets. Preserve history when archiving. Confirm permanent deletion.

Put a short guide above the form. Explain “Yes / No” with “Did you stretch today?” and “Daily amount” with “Read 20 pages”. Show the target and unit fields only for amounts. Offer optional unit suggestions for minutes, hours, pages, glasses, mL, L, km, steps, reps, sets, sessions and times. Allow a custom unit or a blank unit for a simple count. Show a live preview of the daily goal. Units are labels and do not trigger conversions.

Trim names, reject whitespace-only input and check duplicate active names without regard to letter case across all pages. Exclude the habit being edited. Handle restore conflicts clearly. Validate on both client and server. Limit numeric entries to two decimal places and daily habit values to 0–100,000. Make Edit, Cancel, Archive, Restore and Delete distinct. Explain that permanent deletion includes past entries.

Below the form, show active and archived habits separately. Use independent client-side pagination with five entries per page, a stable order and full list counts. Hide navigation when there are five or fewer entries. Otherwise show a range such as “6–10 of 11” and only two navigation buttons with left and right chevron icons. Give each button an accessible name identifying the list and direction. Use generous touch areas and visible keyboard focus.

Disable Previous on the first page and Next on the last. Use native disabled states, visibly subdued styling and bounds checks. Never wrap around. After adding, editing, archiving, restoring, deleting or applying a pack, recalculate page counts and move back to the nearest valid page if needed. Clear pending delete confirmations on page changes. Keep the two lists independent. Pagination applies only to habit management. All active habits still participate in Today, duplicate checks, scores and Insights.

## N. Analytics

Offer 7, 14, 30 and 90 days ending on the chosen date. Include a full series with empty days, step totals, goal days, distance split by enabled sports, streaks and habit completion. Make chart values available by keyboard and touch. Avoid divide-by-zero and distinguish missing data from a failed request. Show the date range and units. Daily, rolling and range totals must agree for the same dates.

Show daily averages over all calendar days in the range, including empty days. Keep the rolling seven days ending on the selected date separate from the selected report period. Label all distances in km and all step values in steps. Let users select a day and see its exact values. Keep chart highlights, labels and previous/next day controls in sync. Include a 30-day routine strip, wake and bedtime streaks over up to 180 days and custom habit completion bars. Explain the denominator used for each rate. Provide an empty state and a separate retry state. No all-time history page is needed.

Day by day

Show one metric at a time with Steps and Distance tabs. Hide Distance in steps-only mode. Show up to seven dated rows with horizontal bars and exact values. Use a consistent scale across the selected range. Mark completed step goals with a check and accessible text. Include earlier and later date controls for longer ranges. Disable unavailable directions and handle a partial first week.

Selecting a row updates the date, exact steps, remaining steps, distance by enabled sport and habit cards together. Use the selected date’s daily records. Ignore late responses from earlier selections. Show loading and retry states instead of presenting unavailable data as zero.

Habit progress

For numeric habits, display the day’s logged amount, target, unit, percentage and amount remaining. For example, 1 of 3 L is 33% with 2 L remaining. Stretching for 9 of 15 minutes is 60% with 6 minutes remaining. Cap the bar at 100% and keep the actual amount visible. Show a simple check-in status for yes/no habits. Separately show goal days and the range total for measurable habits. A partially completed day can show 33% while the seven-day count remains 0 of 7. Never divide a multi-day total by a single-day goal.

## O. Settings

Persist theme, autosave, delays of 500, 900, 1500, 2000 or 3000 ms, quick increments, streaks, weekly progress and preferred analytics range. Default to system theme, 900 ms autosave and 14 days. Provide links to goals, session management, export and logout.

## P. Persistence and recovery

Use SQLite STRICT tables, constraints, owner-scoped prepared statements, foreign keys, WAL, a busy timeout and indexes for dates and habit lookups. Keep files private. Create the schema automatically on first launch. Make initialization safe to repeat and enable all sports by default. Use transactions with rollback for multi-row updates. Shut down gracefully, checkpoint WAL and close the database. Document backup and restore using a stopped service and a protected copy of the complete application data store. Test restore separately.

## Q. Request handling

Use a same-origin Node HTTP API. Include GET /api/health, GET /api/csrf, POST /api/setup, POST /api/login, POST /api/logout, GET /api/sessions, POST /api/sessions/revoke-others and DELETE /api/sessions/:id. Use GET /api/me for minimal setup and session status. Restrict internal auth endpoints. Return consistent JSON errors and appropriate HTTP status codes. Never send SQL errors or stack traces to browsers.

## R. Data API

Implement GET, PUT and DELETE /api/day/:date, GET /api/stats?days=14&to=YYYY-MM-DD, GET and PUT /api/goals, GET and PUT /api/settings, PATCH /api/settings/theme and GET /api/export. Include list and create under /api/habits, update and delete by ID, archive, restore, apply templates and log or clear individual days. Scope every query by authenticated owner. Document example requests using placeholders only.

Use these habit routes consistently

```text
GET and POST /api/habits
PUT and DELETE /api/habits/:id
PATCH /api/habits/:id/archive
POST /api/habits/templates/:id
PUT /api/habits/:id/log
DELETE /api/habits/:id/log?date=YYYY-MM-DD
```

Allow anonymous access only to the minimal startup, health, CSRF, first setup and login operations and required public assets. Require a valid owner session for every private read, write and export. Derive the owner from the session. Never accept an owner ID supplied by the client. Keep health responses minimal.

## S. Security

Use strict schemas, bounded JSON bodies, origin validation, signed CSRF tokens, request rate limits and safe text rendering. Set appropriate CSP, clickjacking protection, MIME protection, referrer policy, noindex and private cache controls. Enable HSTS only with a working HTTPS deployment. Use a fresh random production secret generated with openssl rand -hex 32. Fail closed on missing secrets. Never expose the environment, database or backups as static assets. Trust forwarded headers only behind a proxy that replaces untrusted values.

For every write, including setup and login, enforce the configured origin, check Fetch Metadata when present, require X-Requested-With set to HabitVault and validate X-CSRF-Token against the signed CSRF cookie. Rotate tokens at authentication changes. Accept only the expected content type for JSON payloads. Reject malformed JSON, unknown keys, unsafe object keys and bodies above 32 KB.

Apply these default limits per verified client IP
- Setup and login separately — 6 attempts per 15 minutes with a 15-minute lockout on excess attempts. Clear the corresponding failure counter on success.
- General API reads — 180 per minute.
- General API writes — 60 per minute.

Return HTTP 429 with Retry-After when limited. Bound and expire limiter entries. Document that in-memory limits reset on restart and are local to one process. Configure a trusted proxy only when its client address handling is verified. Never trust arbitrary forwarded IP headers.

Use noindex and nofollow headers, matching page metadata and a restrictive robots file. Enforce access control independently. Log only safe events, opaque request IDs and error codes. Exclude IP details where unnecessary, identities, cookies, headers, tokens, passwords, request bodies, database values and stack traces from routine logs.

## T. Reliability

Separate draft text from committed numeric values. Serialize daily autosaves, associate writes with the correct date and ignore stale responses. Cancel obsolete reads. Preserve unsaved changes on failure, provide retry and prevent duplicate actions. Test rapid edits, date changes and network interruption. Document concurrent-device behavior and any remaining last-write-wins limitations.

Debounce saves using the selected delay. Keep a manual Save option. Skip unchanged values and bound quick increments. Never turn a briefly empty numeric field into a saved zero. Flush pending valid edits before changing dates. On page hide attempt a final keepalive save without claiming guaranteed delivery. Prevent a late response from clearing a newer draft. If offline, retain unsaved work and let the owner retry. Refresh affected summaries only after confirmed writes.

## U. Privacy

Provide an owner-only JSON export of settings, goals, daily records and custom habits. Exclude credentials, secrets and session tokens. Explain that exports contain private routine information and do not replace a restorable database backup. Do not upload logs or activity data to external services.

## V. Local development

Provide a placeholder-only environment template. Explain how to configure the app origin, host, port, timezone, database location, authentication secret, proxy trust and HTTPS mode. Make the port configurable. Bind both development services to 127.0.0.1 and proxy API calls through Vite. Use a consistent origin for cookies and CSRF checks.

Document these commands and what each does

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm test
pnpm typecheck
pnpm build
pnpm start
```

Include working development and production commands for local owner password recovery. Never include real environment values or credentials.

## W. Docker, permissions and deployment

Provide three independent ways to run the app. Let the installer choose ports and storage through configuration.

- Localhost — Run directly with Node.js on the same computer. Bind to 127.0.0.1 by default. Allow plain HTTP only for local development. Keep the setup simple without requiring a domain, Docker or a reverse proxy.

- Docker — Provide a multi-stage Dockerfile and a Compose configuration with persistent storage. Publish the service only on the host loopback interface by default. Ensure the container listener is reachable through the chosen network mode. Explain how to start, stop and restart without losing data.

- Self-hosted with remote access — Support direct Node.js or Docker hosting. Keep the application port private and expose only a trusted HTTPS reverse proxy or secure tunnel. Configure the public origin, secure cookies and trusted forwarding rules together. Complete owner setup privately before allowing external access. Explain how to verify HTTPS and sign-in from another device.

Keep resource usage suitable for a small server with 2 GB RAM. Apply container-specific settings only to Docker deployments.

Document these permission steps in plain language
  1. Determine the actual numeric user and group IDs used by the running service. Account for rootless Docker or user mapping. Never assume the host login and container user match.
  2. Back up existing data before changing ownership. Create the chosen persistent storage before starting the service. Grant ownership only on the dedicated app data and its SQLite files to the mapped service identity. For Docker, check ownership again after mounting storage.
  3. For a single owner use directory mode 0700 and private file mode 0600. Keep the environment file readable only by the account that needs it. Do not recursively change the project tree, use 0777 or run as root to bypass permission errors.
  4. Verify that the service can traverse the required path and create, read, update and remove a temporary test file in its data storage. SQLite also needs directory access for journal, WAL and shared-memory files. Verify persistence after restart.
  5. If the container restarts repeatedly, inspect sanitized logs, mount mapping, ownership, available disk space, memory and health-check configuration before making changes. Never delete the database as a troubleshooting shortcut.

For Docker, keep the runtime filesystem read-only except for persistent data and a small temporary filesystem. Drop capabilities, prevent privilege escalation, limit processes, rotate logs and use an init process. Start with a 256 MB runtime memory budget and measure under load. Give builds a separate memory budget. Include a restart policy and an internal health check using the actual configured port. Document build, startup, status, safe upgrades, rollback, recovery and a tested restore procedure. Explain that a health check reports status and does not by itself restart a container.

Portable Compose defaults

Use ./data:/data with DATABASE_PATH=/data/habitvault.db. Allow installers to choose another storage location without changing application code. Use configurable PUID and PGID with 1000 as fallback for each. Verify the actual mapped identity before granting permissions. Before changing mounts, stop the service, back up the original storage and confirm the new mount contains the expected database.

For Linux host networking, use HOST=127.0.0.1, configurable PORT defaulting to 4822 and no published ports. Default TRUST_PROXY to false and FORCE_HTTPS to true. Explain the explicit local HTTP exception. Use an init process, restart unless stopped, a 64-process limit, a 16 MB temporary filesystem and two rotating 5 MB logs. Use the runtime PORT for the internal GET /api/health check. Include curl verification and the expected HTTP 200 JSON response {"status":"ok"}. Keep proxy, service and health-check ports aligned.

## X. Verification

Run type checking, a clean production build and automated validation tests. Test a temporary fresh database and a second database populated with synthetic test data. Verify all eight masks, decimal precision, steps only, saved targets, discard, network failure and retry, date boundaries, noon and midnight. Test keyboard and touch at 320, 375, 768 and 1280 px. Confirm dashboard and analytics agree. Use synthetic data only. Run a production dependency audit. Report the actual commands, results and anything untested.

Also test 5, 6, 10 and 11 items, both disabled arrows, repeated taps, removing the only entry on the last page and restoring from the archive. Check long unbroken names, custom units and enlarged text at 320, 375, 640, 768, 1024 and 1366 px. Test repeated identical notifications with a simulated clock and confirm dismissal after 2.5 seconds. Check 7,999 versus 8,000 steps and range totals with excluded sports.

Use isolated local tests with synthetic records for setup races, session expiry, logout, owner isolation, CSRF rejection, invalid payloads, throttling, export redaction, data persistence and permission errors. Never test against a live personal installation.

Test install acceptance and dismissal, manual install help, offline reload, reconnect, unsaved edits and private-request bypass. Inspect cache contents. Verify both habit examples, steps-only mode, all reporting ranges, rapid date changes, the first and last week, a non-default port, mapped storage permissions, timezone boundaries and persistence after a restart. Identify which checks used simulations and which ran on real devices.

## Y. Documentation and continuous integration

Add a GitHub Actions workflow for every push and pull request. Use the latest compatible stable actions, a supported Node.js LTS release and current stable pnpm. Give the workflow only read access to repository contents. Install with the frozen lockfile, run tests and type checks, then build both client and server. Never deploy or publish from this workflow. Keep release history in CHANGELOG.md only. Save this reusable prompt in prompt/prompt.md.


Write README.md, SECURITY.md, POLICY.md, CHANGELOG.md, .env.example and a concise deployment checklist. Include API definitions, expected error handling, database migration behavior, known limits and restore steps. Explain which features depend on the host, HTTPS and proxy settings. Avoid unsupported claims about security or uptime.

## Z. Delivery

Deliver a single ZIP containing the full source, lockfile, assets, tests, prompt and Docker configuration in one portable project. Exclude .env, credentials, node_modules, dist, local data, build caches, logs and personal files. Verify archive integrity. Return the ZIP and a short summary of important assumptions and unverified items.
