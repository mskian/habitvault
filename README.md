# HabitVault

<p align="center">
  <img src="./public/icons/icon-192.png" alt="HabitVault Logo" width="120" height="120">
</p>

<h1 align="center">HabitVault</h1>

<p align="center">
  A private, self-hosted habit and goals tracker.
</p>

**Track daily routines, activity and personal goals on a server you control.**

[![HabitVault CI](https://github.com/mskian/habitvault/actions/workflows/ci.yml/badge.svg)](https://github.com/mskian/habitvault/actions/workflows/ci.yml) [![Publish HabitVault to GHCR](https://github.com/mskian/habitvault/actions/workflows/ghcr.yml/badge.svg)](https://github.com/mskian/habitvault/actions/workflows/ghcr.yml)  

HabitVault is a single-owner web app. Open it on your phone or computer, record what you did and see how your habits change over time. Each installation has its own account and SQLite database.

[Quick start](#quick-start) · [Docker](#docker-on-linux) · [Operations](#operations) · [API](#api-reference) · [Privacy](POLICY.md) · [Security](SECURITY.md) · [Build prompt](prompt/prompt.md) . [How it works?](FLOW.md) . [Install via ghcrio (recommended)](#install-via-ghcrio-recommended)

## A day with HabitVault

| Screen | What you can do |
| --- | --- |
| Today | Record wake-up and bedtime, steps, walks, runs and rides. Review your daily score and rolling seven-day distance. |
| Habits | Start with a template or create a check-in or numeric goal like reading 20 pages. Edit, archive or restore habits. Browse five at a time in each list. |
| Goals | Choose which sports count. Turn all three off for steps-only activity tracking. A zero distance target pauses the goal while an enabled sport still counts towards distance. |
| Insights | Compare 7, 14, 30 or 90 days. Select a day for exact values, review streaks and see progress by habit. |
| Settings | Choose a theme, adjust automatic saving, manage signed-in devices and export your records. |

**Example.** Walk 2 km and cycle 8 km. With both enabled, Today shows 10 km. Switch cycling off and the total becomes 2 km. Your ride stays in the database. Re-enable cycling to include it again. Steps are counted separately.

The calendar uses India time (Asia/Kolkata) and a 12-hour clock. Changing the server timezone alone does not change the app’s day boundaries.

## Quick start

Use Node.js 24, pnpm and a terminal in the project root. The examples use a POSIX shell. For Docker, skip to [Docker on Linux](#docker-on-linux).

If pnpm is missing, install the project’s declared release with `npm install -g "$(node -p "require('./package.json').packageManager")"`. Check the tools with `node --version` and `pnpm --version`.

1. Create a private configuration. Keep any existing configuration when upgrading.

   ```sh
   cp -n .env.example .env
   chmod 600 .env
   openssl rand -hex 32
   ```

2. Paste the generated value into `BETTER_AUTH_SECRET` in `.env`. Generate a different value for `CSRF_SECRET` or leave it empty to derive it from the authentication secret. Keep both private.
3. For development, use the values below. Keep the two URLs identical.

   ```dotenv
   NODE_ENV=development
   HOST=127.0.0.1
   PORT=4825
   APP_ORIGIN=http://127.0.0.1:5173
   BETTER_AUTH_URL=http://127.0.0.1:5173
   DATABASE_PATH=./data/habitvault.db
   TRUST_PROXY=false
   FORCE_HTTPS=false
   ```

4. Install and start the app.

   ```sh
   pnpm install --frozen-lockfile
   pnpm dev
   ```

5. Open [HabitVault locally](http://127.0.0.1:5173). Create the owner account before granting network access. Keep your username, email and password available for future sign-ins. Registration closes once the owner exists.

Use only one running server per database. Stop development with Ctrl+C before starting another mode on the same port.

## Docker on Linux

Install Docker Engine with Compose. This configuration uses Linux host networking. The app listens on the host’s loopback interface at port 4825. It has no separate published port.

**Prepare the installation**

- Follow steps 1 and 2 above. For a private local trial, set both URLs to `http://127.0.0.1:4825` and both proxy and HTTPS flags to `false`. Use plain HTTP only on loopback.
- In `docker-compose.yml`, replace the host side of the supplied data mount with your chosen storage location. For the following commands, set the volume entry to `./data:/data`. Keep the container side unchanged. If upgrading, point it at your existing data instead of creating an empty vault.
- Compose overrides the runtime host, port, database path and production mode. The supplied service runs as UID and GID 1000. Check the effective IDs first if using rootless Docker or user mapping.

For a fresh installation with the supplied IDs, prepare only the dedicated data directory. Do not change ownership of the project or grant world-write access.

```sh
sudo install -d -m 0700 -o 1000 -g 1000 ./data
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs --tail=80 habitvault
curl -fsS http://127.0.0.1:4825/api/health
```

Open [the local service](http://127.0.0.1:4825) and complete setup. On a remote host, use a private SSH tunnel from your computer for initial setup.

```sh
ssh -N -L 4825:127.0.0.1:4825 USER@SERVER
```

Replace USER and SERVER with your SSH details. Keep that terminal open and use the local address above.

### Remote access with HTTPS

Keep the backend private. Forward your own HTTPS origin to the loopback service using a trusted reverse proxy or tunnel. Set both URL variables to the exact public origin, including the scheme and any nonstandard port. Set `FORCE_HTTPS=true`. Enable `TRUST_PROXY=true` only when the proxy overwrites client-supplied forwarding headers and direct access is restricted. Forward the original host and protocol. Disable caching of private responses.

Apply the new environment with `docker compose up -d --force-recreate`. Verify sign-in, saving and sign-out over HTTPS. A restart alone does not load a changed environment file.

---

## install via ghcr.io (Recommended)

- Navigate to your project

```sh
sudo mkdir -p /var/www/habitvault
cd /var/www/habitvault
```

- Download the deployment files after pushing them to GitHub

```sh
BASE="https://raw.githubusercontent.com/mskian/habitvault/main/ghcr"

curl -fsSLO "$BASE/docker-compose.ghcr.yml"
curl -fsSLO "$BASE/hv-ghcr"
curl -fsSLO "$BASE/.env.ghcr.example"

chmod +x hv-ghcr
```

- Configure environment

```sh
cd /var/www/habitvault/ghcr
bash hv-ghcr init
nano .env.ghcr
```

- Configure these values:

```sh
HV_IMAGE=ghcr.io/mskian/habitvault:latest
HV_DATA_DIR=/var/www/habitvault/data

PUID=1000
PGID=1000

PORT=4822
TZ=Asia/Kolkata

APP_ORIGIN=https://your-domain.com

BETTER_AUTH_SECRET=YOUR_EXISTING_SECRET
CSRF_SECRET=YOUR_EXISTING_CSRF_SECRET

TRUST_PROXY=true
FORCE_HTTPS=true
```

- update permission

```sh
chmod 600 .env.ghcr
```

- create database data folder


```sh
sudo install -d -o 1000 -g 1000 -m 0700 /var/www/habitvault/data
```

- Update permissions


```sh
sudo chown -R 1000:1000 /var/www/habitvault/data
sudo chmod 700 /var/www/habitvault/data
```

- Start HabitVault

```sh
bash hv-ghcr pull
bash hv-ghcr up -d
bash hv-ghcr health
```

- Future updates

Whenever you publish a new Docker image

```sh
cd /var/www/habitvault/ghcr

bash hv-ghcr backup &&
bash hv-ghcr pull &&
bash hv-ghcr up -d --no-build --wait --wait-timeout 120 &&
bash hv-ghcr health
```

- Monitor RAM usage

```sh
docker stats --no-stream "$(bash hv-ghcr ps -q habitvault)"
```

- Full CLI Comamands

| Action | Command |
|---|---|
| Start | `bash hv-ghcr start` |
| Stop | `bash hv-ghcr stop` |
| Restart | `bash hv-ghcr restart` |
| Status | `bash hv-ghcr ps` |
| Health | `bash hv-ghcr health` |
| Live logs | `bash hv-ghcr logs -f` |
| Last 100 logs | `bash hv-ghcr logs --tail=100` |
| Password reset | `bash hv-ghcr reset-password` |
| Database backup | `bash hv-ghcr backup` |
| Pull latest image | `bash hv-ghcr pull` |
| Remove container | `bash hv-ghcr down` |

- Create a backup

```sh
umask 077
mkdir -p "$HOME/habitvault-backups"

BACKUP="$HOME/habitvault-backups/habitvault-$(date +%F-%H%M%S).tar.gz"

sudo tar -C /var/www/habitvault/data -czf - . > "$BACKUP"

tar -tzf "$BACKUP"
```
---

### Standalone Docker alternative

Use this instead of Compose. Prepare the same storage permissions and environment first. These commands assume the original service port and a dedicated data directory.

```sh
docker build -t habitvault:local .
docker run -d --name habitvault --init --network host --restart unless-stopped \
  --env-file .env -e NODE_ENV=production -e HOST=127.0.0.1 -e PORT=4825 \
  -e DATABASE_PATH=/data/habitvault.db --user 1000:1000 \
  --mount "type=bind,src=$PWD/data,dst=/data" \
  --read-only --tmpfs /tmp:noexec,nosuid,size=16m --cap-drop ALL \
  --security-opt no-new-privileges:true --memory 256m --pids-limit 64 \
  --log-opt max-size=5m --log-opt max-file=2 habitvault:local
docker logs --tail 80 habitvault
docker inspect --format '{{.State.Health.Status}}' habitvault
docker stop habitvault
docker start habitvault
```

### Production without Docker

Use a dedicated non-root service account, persistent writable storage and the same production origin and HTTPS rules. Set `NODE_ENV=production` in the service environment. Use a process supervisor for automatic startup.

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm start
```

## Operations

### Health and lifecycle

The health endpoint accepts **GET**. A successful response is HTTP 200 with `{"status":"ok"}`. It confirms that the HTTP service responds. Test saving separately to verify database writes. The examples use the repository default port. If you change it, also align the Compose service, image health check, proxy and relevant development settings.

```sh
curl -i http://127.0.0.1:4825/api/health
docker compose ps
docker inspect --format '{{.State.Health.Status}}' habitvault
docker compose logs -f --tail=100 habitvault
docker compose restart habitvault
docker compose stop habitvault
docker compose start habitvault
```

Run commands individually as needed. Ctrl+C exits log viewing. Use `docker compose down` to remove the Compose container and network resources. The host bind mount remains. Use `docker compose up -d` to recreate the service.

### Password recovery

Run **one** command on the trusted host against the correct database. Confirm the owner email and enter the new password at the hidden prompts. The reset signs out every session.

| Installation | Command |
| --- | --- |
| Source | `pnpm run reset-password` |
| Compiled server | `pnpm run reset-password:prod` |
| Compose | `docker compose exec habitvault node dist/server/cli/reset-password.js` |
| Standalone Docker | `docker exec -it habitvault node dist/server/cli/reset-password.js` |

### Back up, upgrade and restore

Settings → Export Backup downloads personal records as JSON. To restore the full installation, keep a separate protected database backup. The following example assumes the Compose mount above and a private backup location outside the project.

```sh
umask 077
backup="$HOME/habitvault-$(date +%Y%m%d-%H%M%S).tar.gz"
docker compose stop habitvault
sudo tar -C ./data -czf - . > "$backup" && tar -tzf "$backup"
docker compose start habitvault
```

Check the archive before relying on it. Store an encrypted copy off the server and keep configuration and secrets separately. For an upgrade, retain the previous source revision, update the source, check the mount and run `docker compose up -d --build`. Verify health and an existing entry.

To restore, stop the service, extract the trusted archive into a fresh private directory, verify ownership and point the mount there. Keep the previous directory intact. Start with the matching application revision and configuration. Check sign-in and several dates before reopening access. Test restores separately.

### Troubleshooting

| Symptom | First checks |
| --- | --- |
| Repeated restarts | Read logs. Check the production secret, port conflicts, free space, memory and write access for the service user. |
| Read-only database | Verify the actual mount, directory permissions and SQLite sidecar files. A bind mount overrides image ownership. |
| Unexpected setup screen | Stop before creating an account. Verify the database path and mount against the previous installation. |
| Sign-in or save rejected | Match the browser origin, both configured URLs, HTTPS mode and proxy headers. Check the server clock. |
| Too many requests | Wait for the retry interval. Check that the proxy passes a trustworthy client address. |
| Save failed | Keep the tab open, reconnect and retry. A disappearing notice does not mean the save succeeded. |

## Development

React, TypeScript, Tailwind CSS and Vite power the interface. TanStack Router and Query handle navigation and data fetching. The Node HTTP server uses Better Auth, Zod and built-in SQLite.

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Run both development services |
| `pnpm run dev:server` / `pnpm run dev:client` | Start one development service |
| `pnpm test` | Run goal validation tests |
| `pnpm run typecheck` | Check client and server types |
| `pnpm run build:client` / `pnpm run build:server` | Compile one side |
| `pnpm run build` | Build both sides |
| `pnpm start` | Run the production build |
| `pnpm run fetch-fonts` | Refresh local font assets during development. Requires network access. |

GitHub Actions runs tests, type checks and the production build on pushes and pull requests. CI uses the newest Node 24 patch and stable pnpm in a disposable checkout. Local and Docker builds retain their project pins. CI has read-only repository access and does not deploy.

## API reference

Use the same origin as the web app. Only health, CSRF bootstrap, minimal session status, initial setup and login are public API operations. Private data requires the owner session. See [request protection](SECURITY.md) before implementing a client.

| Group | Method & Path | Purpose |
| --- | --- | --- |
| Health | `GET /api/health` | Minimal container health check |
| Auth | `GET /api/csrf` | Bootstrap signed CSRF cookie |
| Auth | `GET /api/me` | Return setup & session state |
| Auth | `POST /api/setup` | One-time owner account creation |
| Auth | `POST /api/login` | Sign in with username + email + password |
| Auth | `POST /api/logout` | End current session and rotate CSRF cookie |
| Sessions | `GET /api/sessions` | List active owner sessions (masked IPs) |
| Sessions | `POST /api/sessions/revoke-others` | Sign out all other devices |
| Sessions | `DELETE /api/sessions/:id` | Revoke one non-current device session |
| Daily | `GET /api/day/:date` | Load day log, custom habits, goals, streaks, weekly km |
| Daily | `PUT /api/day/:date` | Save daily activity log (`YYYY-MM-DD`) |
| Daily | `DELETE /api/day/:date` | Clear a single day's activity log |
| Insights | `GET /api/stats?days=14&to=YYYY-MM-DD` | Range totals, daily series, streaks, habit completion |
| Habits | `GET /api/habits` | List active/archived habits and template packs |
| Habits | `POST /api/habits` | Create a custom habit |
| Habits | `PUT /api/habits/:id` | Edit a custom habit and resync completion logs |
| Habits | `PATCH /api/habits/:id/archive` | Archive or restore a habit |
| Habits | `DELETE /api/habits/:id` | Permanently delete a habit and its logs |
| Habits | `POST /api/habits/templates/:id` | Apply a starter template pack |
| Habits | `PUT /api/habits/:id/log` | Save daily progress for an active habit |
| Habits | `DELETE /api/habits/:id/log?date=YYYY-MM-DD` | Clear one habit's log for a date |
| Goals | `GET /api/goals` | Fetch daily/weekly goals |
| Goals | `PUT /api/goals` | Update daily/weekly goals |
| Settings | `GET /api/settings` | Fetch dashboard & auto-save preferences |
| Settings | `PUT /api/settings` | Save dashboard & auto-save preferences |
| Settings | `PATCH /api/settings/theme` | Update saved theme mode |
| Export | `GET /api/export` | Download a JSON export of activity, goals, settings and habits |


## License

[MIT](LICENSE)
