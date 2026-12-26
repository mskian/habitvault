# HabitVault security

## Report a vulnerability privately

Use the repository’s **Security → Advisories → Report a vulnerability** option if enabled. Otherwise ask the maintainer for a private channel without posting sensitive details. Never share an owner password, live session cookie, token, database, environment file or personal export.

Include the affected revision, installation mode, expected and observed behavior, impact and a minimal example using synthetic records. If your own installation may be compromised, restrict network access first. Preserve protected logs, review device sessions and use the local password reset procedure from a trusted host. Rotate exposed secrets and check backups before reopening access.

## Security model

Each installation has one owner. A setup lock and SQLite constraint prevent additional accounts. **The first person who completes setup becomes the owner.** Keep a fresh installation and any uninitialized replacement database private.

Better Auth handles password hashing and server-side sessions. Username and email identify the same owner. They do not constitute independent authentication factors. Session cookie caching is disabled. Sessions have a seven-day expiry window that can refresh with use. Sign out other devices in Settings. The [password recovery command](README.md#password-recovery) invalidates all sessions.

The host administrator can access storage and perform password recovery. Protect shell access, backups and the Docker daemon accordingly.

## Request protection

- Public API operations are limited to health, CSRF bootstrap, minimal session status, initial setup and login. Internal Better Auth routes are blocked. Private operations check the session and use the owner identity on the server.
- For a write, obtain the CSRF token from `GET /api/csrf`, retain the matching cookie and send `X-CSRF-Token` and `X-Requested-With: HabitVault`. Use the configured origin. Production requires an accepted Origin or Referer. Cross-site fetch metadata is rejected. Use the new token after authentication changes.
- JSON requests are bounded to 32 KiB. Server validation and prepared SQL statements protect data independently of the browser form.
- Browser controls include a content security policy, framing restrictions and MIME protections. Use HTTPS for remote access. Search engine directives are only indexing preferences.
- The health endpoint confirms HTTP availability. It does not verify database durability, backup health or the security of a deployment.

### Default request limits

| Scope per client IP | Limit |
| --- | --- |
| Setup and login, tracked separately | 6 attempts per 15 minutes, with a 15-minute block when exceeded |
| General API reads after the health route | 180 per minute |
| General API writes | 60 per minute |

A successful login or setup resets its corresponding attempt counter. Clients should respect HTTP 429 and Retry-After. Limits reside in process memory and reset on restart. Clients behind the same network may share a limit. Verify the forwarding chain before trusting proxy headers.

## Before publishing source

- Inspect staged files and history for credentials and private deployment details. Exclude environment files except a sanitized example, SQLite files including sidecars, exports, logs, archives and generated builds.
- Rotate any credential previously committed. Removing a file from the latest revision does not erase earlier copies.
- Keep workflows read-only and run untrusted pull requests without secrets. The supplied workflow runs validation tests, type checks and builds. It never deploys.
- Review dependency advisories and lockfile changes. Run `pnpm audit --prod` when registry access is available. Passing CI alone cannot establish security.

## Deployment checklist

- Use separate random secrets for different installations. Protect the environment file with owner-only permissions. Avoid sharing rendered Compose configuration.
- Run as a non-root account. Keep application data outside public assets. Restrict the data directory to the mapped service identity and protect database files and backups.
- Keep the backend on loopback. Terminate HTTPS at a trusted endpoint, overwrite forwarding headers and disable caching of authenticated content. Set both origin URLs consistently. Enable HTTPS mode for remote use.
- Keep the operating system, Node runtime and container images patched. Back up before upgrading. Test restoration away from production.
- Check that a signed-out request to `GET /api/goals` returns 401, revoked sessions stop working and the public site cannot serve configuration or database files.

For operational commands, see [the deployment guide](README.md#docker-on-linux). For stored information and retention, see [the privacy policy](POLICY.md).
