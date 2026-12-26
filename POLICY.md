# HabitVault privacy policy

HabitVault runs on a computer or server chosen by its owner. One installation supports one account. The project does not operate a central account service, run advertising or include third-party analytics. Publishing the source code does not publish the data from a private installation.

**Who can access my records?** The signed-in owner can view and export them. Anyone with administrative access to the server, storage or backups may also be able to read them. If someone hosts the app for you, ask that operator about access, retention and deletion before entering personal information.

## What the app uses

| Information | Why it is needed |
| --- | --- |
| Username, email and password hash | Create and verify the owner account and support recovery on the server. |
| Session identifiers, expiration times and available device or network details | Keep you signed in, identify active sessions and let you sign out other devices. IP addresses are masked in the device list. |
| Steps, distances, wake-up and bedtime entries | Calculate progress, distance totals and routine streaks. |
| Habit names, targets, units, dates and completion records | Track daily goals and calculate trends. |
| Theme, display choices and save preferences | Keep the app consistent between visits. |

Records are stored in a SQLite database on the host. HabitVault does not provide end-to-end encryption or automatic database file encryption. Use protected storage and encrypted backups where appropriate. HTTPS protects traffic between your browser and the HTTPS endpoint.

## Browser storage and service providers

The browser uses cookies for sign-in and protection against forged requests. Local storage remembers the theme under `hv_theme`. Clearing browser data may sign you out and reset local preferences. Server records remain.

Fonts are served locally. Normal use does not require an advertising or analytics service. Hosting providers, reverse proxies, tunnels, administrators and backup services may process connection details, request paths or content according to their configuration. A provider terminating HTTPS can see the requests it handles. Review its policies and log settings.

The application records operational events and error codes for troubleshooting. Infrastructure logs may contain more detail. Limit access and retention. Avoid sending personal data, database copies or unedited logs to a public issue tracker.

## Your choices

- **Review or correct** entries on Today, Habits and Goals. Turning off a sport changes totals while keeping its history.
- **Archive** a habit to remove it from active tracking while preserving past records. Permanent deletion removes that habit and its entries from the live app.
- **Export** a JSON copy in Settings. It contains personal activity, goals, settings and habits. Handle it like a private document. It does not include passwords or sign-in tokens.
- **End access** by signing out or revoking other sessions in Settings. A password reset revokes all sessions.
- **Remove an installation** by stopping the service and securely removing its database, associated SQLite files, exports and backups you control. Confirm the correct storage before deleting anything.

## Retention and questions

There is no automatic retention deadline for activity history. Records remain until edited or removed. Sessions expire or can be revoked. Deleted information may remain in earlier backups, snapshots, logs or downloaded exports until their separate retention periods end.

For a data request, contact the operator of your installation privately. If you run it yourself, you control those copies. For security concerns, follow the [private reporting instructions](SECURITY.md). Operators who change the app or add external services should update this notice to describe their deployment.
