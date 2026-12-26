# How HabitVault works

HabitVault is a self-hosted habit tracker for one owner. You can use it from several devices. Each device signs in to the same server, where a SQLite database holds your records.

**A day in practice.** Log your wake-up time, walk 2 km, run 5 km and record 8,000 steps. In the evening, check how much water you drank and log your bedtime. Insights shows 7 km if both sports are enabled. Your 8,000 steps stay separate from that distance.

[Sign-in](#1-owner-access) · [Daily tracking](#2-daily-tracking) · [Security](#3-how-the-server-checks-a-save) · [Insights](#4-reading-insights) · [Offline use](#5-installation-and-offline-use) · [Hosting](#6-hosting-and-recovery)

## 1. Owner access

Keep a new installation private until you finish setup. **The first person to complete setup becomes the owner.** If the setup screen ever reappears unexpectedly, check the database location before creating an account.

```mermaid
flowchart TD
    A["Open HabitVault"] --> B{"Owner exists?"}
    B -->|No| C["Create the owner account"]
    C --> D["Close registration"]
    D --> E{"Valid session?"}
    B -->|Yes| E
    E -->|Yes| F["Open Today"]
    E -->|No| G["Enter username, email and password"]
    G --> H{"Sign-in accepted?"}
    H -->|Yes| I["Better Auth creates a session"]
    I --> F
    H -->|No| J["Show a generic error or wait before retrying"]
    J --> G
    classDef blue fill:#1554ad,stroke:#103878,color:#fff
    class A,F,I blue
```

- The application checks setup status, and a database rule prevents a second owner account.
- Better Auth manages password hashes and sessions. The username and email identify the owner. They do not provide multi-factor authentication.
- The browser carries a session cookie. The server checks access again for private requests. Signing out another device in Settings revokes its session.
- A server operator can reset the password using the local recovery command. This revokes all active sessions.

## 2. Daily tracking

Choose a date before editing. The app keeps each day's entries separate. Replacing 12 pages with 20 pages records a total of 20 for that day.

```mermaid
flowchart TD
    A["Choose a date on Today"] --> B["Steps and enabled sports"]
    A --> C["Wake-up and bedtime"]
    A --> D["Custom habits"]
    D --> E["Yes or no, or a measured amount"]
    B --> F{"Is the entry valid?"}
    C --> F
    E --> F
    F -->|No| G["Show what to correct and keep the draft"]
    G --> F
    F -->|Yes| H["Automatic save or Save button"]
    H --> I{"Server confirms the save?"}
    I -->|Yes| J["Refresh totals and Insights"]
    I -->|No| K["Keep edits in the open tab and offer retry"]
    K --> H
    classDef blue fill:#1554ad,stroke:#103878,color:#fff
    class A,H,J blue
```

| Screen | What changes |
| --- | --- |
| Today | Record steps, activities, routine times and habit progress for the selected date. |
| Habits | Create a habit or start from a template. Active and archived lists each show five items per page. Archiving keeps history. Permanent deletion removes the habit and its entries. |
| Goals | Set daily step and sport targets, a rolling seven-day distance goal and routine times. Switch off all sports for steps-only activity tracking. |
| Insights | Choose 7, 14, 30 or 90 days. Select a date to see its exact activity and habit values. |
| Settings | Change the theme, save behavior and dashboard preferences. Review devices or export records. |

**How scoring works.** The daily score counts completed checks against eligible checks. These include steps, enabled sports with positive daily goals, both routines and each active habit. The weekly distance target is separate. Completing 4 of 5 checks gives 80%.

**Turning off a sport** removes its distance from displayed totals across dates while preserving the recorded value. Keeping a sport enabled with a zero target still counts its distance but removes that goal from the score.

## 3. How the server checks a save

This diagram follows a private update such as saving a walk. Setup and login have separate access rules.

```mermaid
flowchart TD
    A["Browser sends a daily update"] --> B{"Within request limits?"}
    B -->|No| C["429 · Wait before retrying"]
    B -->|Yes| D{"Request source and CSRF token valid?"}
    D -->|No| E["403 · Reject the request"]
    D -->|Yes| F{"Active owner session?"}
    F -->|No| G["401 · Sign in again"]
    F -->|Yes| H{"Valid date, fields and values?"}
    H -->|No| I["Reject the invalid entry"]
    H -->|Yes| J["Save under the signed-in owner and date"]
    J --> K["SQLite confirms the write"]
    K --> L["Return the saved result"]
    classDef blue fill:#1554ad,stroke:#103878,color:#fff
    class A,J,K,L blue
```

### What each control does

| Control | Purpose |
| --- | --- |
| Owner session | Limits access to private records, settings, device management and exports. |
| CSRF protection | Helps stop another site from submitting changes through a signed-in browser. The server checks request metadata, the allowed origin or referrer, a custom header and a signed token matching its cookie. |
| Input validation | Checks dates, units, numeric limits and expected fields. JSON request bodies are limited to 32 KiB. |
| Database queries | Prepared statements keep input values separate from SQL. Private queries use the authenticated owner's identity. |
| Browser headers | Restrict resource loading and framing. Private API responses carry no-store directives. |
| HTTPS | Protects traffic up to the HTTPS endpoint. The operator must configure the endpoint and proxy correctly. |

### Default limits per client IP

| Request type | Limit |
| --- | --- |
| Setup and login | Separate counters of 6 attempts per 15 minutes. Exceeding the allowance triggers a 15-minute block. |
| General API reads | 180 per minute |
| General API writes | 60 per minute |

A successful setup or login resets its corresponding attempt counter. On HTTP 429, respect the Retry-After header. Counters live in server memory and reset on restart. A proxy configuration mistake can cause many users to share one counter.

### Public and private API boundaries

| Access | Examples |
| --- | --- |
| Public bootstrap | GET /api/health, GET /api/csrf and GET /api/me for minimal status |
| Restricted entry points | POST /api/setup while no owner exists, and POST /api/login with credentials |
| Signed-in owner | Daily entries, habits, goals, statistics, settings, devices, export and logout |
| Blocked | Direct access to internal /api/auth routes |

## 4. Reading Insights

The chart shows one metric at a time. Switch between Steps and Distance, move through the range seven dates at a time and select a row. The selected date controls the daily details. The full range controls the summary.

```mermaid
flowchart TD
    A["Choose a reporting range"] --> B["Load daily totals and habit history"]
    B --> C["Compare Steps or Distance"]
    C --> D["Select one date"]
    D --> E["Load that day's habit entries"]
    E --> F["Daily progress and amount remaining"]
    B --> G["Range totals and fully completed days"]
    F --> H["Habit progress card"]
    G --> H
    classDef blue fill:#1554ad,stroke:#103878,color:#fff
    class A,D,H blue
```

| Habit | Selected day | Progress | Remaining |
| --- | --- | ---: | --- |
| Drink water | 1 of 3 L | 33% | 2 L |
| Stretch | 9 of 15 minutes | 60% | 6 minutes |
| Read | 25 of 20 pages | 100% | 0 pages |

**Why can 33% appear beside 0 of 7 days?** The bar shows how much of today's target you reached. The seven-day count includes only days when you met the entire target. Extra pages stay in the logged total even when the bar reaches 100%.

An unavailable daily record is shown separately from a recorded zero. A longer reporting range does not change the rolling seven-day distance goal.

## 5. Installation and offline use

Open the app online and sign in first. Choose **Install app** on Today. If the browser offers no native prompt, follow its menu instructions. On iPhone or iPad, open Safari and choose **Share → Add to Home Screen**.

```mermaid
flowchart TD
    A["Browser request"] --> B{"Eligible page navigation?"}
    B -->|No| C["Browser handles the request normally"]
    B -->|Yes| D["Request the page from the server"]
    D --> E{"HTTP response received?"}
    E -->|Yes| F["Show the server response, including errors"]
    E -->|Network failure| G["Show the generic offline page if available"]
    G --> H["Reconnect and choose Try again"]
    H --> D
    classDef blue fill:#1554ad,stroke:#103878,color:#fff
    class A,D,G blue
```

- The service worker caches only the generic offline page. It must first activate during an online visit.
- The fallback applies only to same-origin GET document navigations without a query string on Today, Habits, Goals, Insights and Settings.
- Login, setup, API calls, session checks, tokens, exports and writes bypass the fallback. The worker never queues or replays a save.
- If connectivity drops while editing, keep the tab open. Reconnect and check the save status before leaving. A temporary message disappearing does not confirm a save.

## 6. Hosting and recovery

```mermaid
flowchart TD
    A["Phone or computer"] -->|Remote HTTPS| B["Trusted reverse proxy or tunnel"]
    B --> C["HabitVault on loopback"]
    D["Local browser"] --> C
    C --> E["Node.js application and Better Auth"]
    E --> F[("SQLite on persistent storage")]
    F -->|Operator backup| G["Protected recovery copy"]
    classDef blue fill:#1554ad,stroke:#103878,color:#fff
    class B,C,F blue
```

| Operator task | What to verify |
| --- | --- |
| First launch | Complete setup privately before allowing remote access. Keep secrets and live data out of source control. |
| Docker storage | A portable mount such as ./data to /data must point to the correct database. Match the storage owner to the actual service user and group. Avoid world-writable permissions. |
| Remote access | Use HTTPS and keep the backend on loopback. Trust forwarded headers only when a controlled proxy replaces incoming values. |
| Health | GET /api/health should return HTTP 200 and `{"status":"ok"}`. Test a save separately to verify database writes. |
| Timezone | The current app uses Asia/Kolkata for its calendar. Changing Docker TZ alone does not change those calculations. |
| Backup | Export JSON for a readable copy of records. For recovery, stop the service and back up the complete database directory. Protect configuration separately and test restoration. |

**Privacy boundary.** The server operator controls the database. Anyone with sufficient host or backup access may be able to read it. HabitVault does not provide end-to-end encryption. Protect the host, storage, exported files and backups. Review logging at any proxy or tunnel used for remote access.

This guide explains the application design. A deployment still needs its own configuration review and security testing.
