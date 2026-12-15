# Testing Room — Sponsor Pre-Access Portal

Sponsor screening portal for *Testing Room: A Short Film*. Next.js (App Router) on Vercel, PostgreSQL on Supabase, signed HLS playback on Mux. The browser never receives the database password, the admin key, the JWT secret, or a raw MP4 URL.

Sponsors and their codes live only in the `sponsor_keys` table. The app reads that table on every request. A row you add or edit in the Supabase Table Editor is what the gate, the countdown, and the admin ledger use.

## 1. Create the Supabase project

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**.
3. Paste the full contents of [`supabase/migrations/20261214120000_init.sql`](supabase/migrations/20261214120000_init.sql) and run it.
4. Open **Table Editor → `sponsor_keys`**. You should see an empty table.

The migration creates `sponsor_keys`, `audit_logs`, and `auth_rate_limits`. Row Level Security is on and no policies are granted to the anon key, so the public Supabase API cannot read keys. This app connects with `DATABASE_URL` (the database password), which bypasses RLS. Do not put the anon key or the service role key in the frontend.

## 2. Add a sponsor by hand

1. In the Table Editor, open `sponsor_keys`.
2. Click **Insert → Insert row**.
3. Type `sponsor_name` (a person, company, or team). That is the only field you need.
4. Leave `code` empty. On save, Postgres generates `TR-XXXX-XXXX` (Crockford base32, no `0`, `O`, `1`, `I`, or `L`).
5. Leave `status` as `UNUSED`. The clock does not start until that sponsor enters the key.
6. Save. The generated code appears on the row. Copy it and send it to the sponsor.

To type a code yourself, enter it as `TR-XXXX-XXXX` using only `23456789ABCDEFGHJKMNPQRSTVWXYZ`. It is stored in uppercase. Any other shape is rejected by the check constraint.

You can rename a sponsor later by editing `sponsor_name`. The ledger picks that up on its next refresh (about 15 seconds) without a redeploy.

Leave these columns alone unless you mean to change the clock:

| Column | What it does |
| --- | --- |
| `access_minutes` | Length of the window, in minutes. Default `7200` (120 hours). |
| `remaining_ms` | Filled from `access_minutes × 60000` on insert, and again if you change `access_minutes` while the key is `UNUSED`. |
| `expires_at` | Empty until first entry. Then it is the deadline. |
| `status` | `UNUSED`, then `ACTIVE`, then `EXPIRED`. |
| `revoked` | `true` pauses the key (same as **KILL ACCESS**). |
| `tracked_remaining_ms`, `tracked_expires_at` | Internal. Do not edit. The app compares them with `remaining_ms` and `expires_at` to notice your edits. |

Changing `access_minutes` on a key that is already `ACTIVE` does not move the live deadline. To change a running clock, edit `expires_at` or `remaining_ms` (see below).

## 3. Make a 2-minute test key

Use this to watch the countdown, **OBSERVATION CLOSED**, and kill/restore without waiting five days.

1. Table Editor → `sponsor_keys` → **Insert → Insert row**.
2. `sponsor_name`: `COUNTDOWN TEST`
3. `access_minutes`: `2`
4. Leave `code` blank. Leave `status` as `UNUSED`. Leave `expires_at` empty. Do not type `remaining_ms`; the trigger sets it to `120000` (2 × 60 × 1000).
5. Save and copy the generated code.
6. Open the site and enter that code. The screening room counts `00D : 00H : 02M : 00S` and ticks every second.
7. At zero, the player stops and the screen switches to the amber **OBSERVATION CLOSED.**
8. **Kill / restore:** while the key is still running, open the admin ledger and choose **KILL ACCESS**, or set `revoked` to `true` on the row. The sponsor's next heartbeat (every 30 seconds, and whenever the tab becomes visible) stops the video and shows **ACCESS TERMINATED.** The remaining time stays frozen. **RESTORE ACCESS**, or set `revoked` back to `false`, and the leftover time starts again on the next entry.
9. **Shorter than a minute** (the minutes column cannot be 0): after the key is `ACTIVE`, either
   - set `remaining_ms` to the milliseconds you want (for example `20000` for 20 seconds), or
   - set `expires_at` to a timestamp a few seconds ahead.
   Do not also edit `tracked_remaining_ms` or `tracked_expires_at`. The next heartbeat applies the new value. If you changed both `remaining_ms` and `expires_at` in one save, `expires_at` wins.

`access_minutes` must be a whole number greater than 0. `1` is a one-minute key. `7200` is the real 120-hour window.

You can issue the same kind of key from the admin ledger (**ISSUE KEY**, minutes field `2`) instead of the Table Editor. That insert goes to this same table.

## 4. Optional sample keys

From the project directory, with `DATABASE_URL` set:

```bash
npm run seed
```

The script loads `.env.local` or `.env` if those files exist. It inserts five standby sponsors (Aurelia Vance, Marcus Thorne, Elena Rostova, Julian Mercer, Victor Kael) at the default 7200 minutes, skips names that already exist, and prints each code. It does not create the 2-minute test key; add that yourself so a short key is never mixed into a real send.

## 5. Mux signed playback

1. Upload the master in Mux and create a playback ID with the **Signed** policy. Do not enable a public MP4 rendition.
2. Create a signing key. Copy the key id and the private key (base64 or PEM).
3. In Mux, restrict playback referrers to your production domain when you are ready to go live.
4. Put `MUX_PLAYBACK_ID`, `MUX_SIGNING_KEY_ID`, and `MUX_SIGNING_PRIVATE_KEY` in the environment. The app signs a 15-minute playback JWT and refreshes it from the screening-room heartbeat. The forensic `sponsor_code` watermark stays on top of the player, including fullscreen.

You can leave all three Mux variables unset. Sponsor entry, the countdown, kill/restore, and expiry still run. Verify and heartbeat return `playback: null`, and the screening room shows **VIDEO NOT CONFIGURED** in place of the player, with the watermark still on that frame. The server logs `VIDEO TEST MODE` once per process. As soon as all three Mux values are set, the next login and heartbeat use signed playback with no code change. Set `VIDEO_TEST_MODE=true` to keep the placeholder even after Mux is configured. The response never contains an MP4 URL.

### Optional Mux DRM

Mux DRM must be enabled for the Mux environment, and the asset must have a DRM-policy playback ID created with that environment's DRM configuration. DRM is a paid Mux Video add-on; the [current DRM guide](https://www.mux.com/docs/guides/protect-videos-with-drm) lists its access and per-license pricing. Apple playback also requires an Apple FairPlay certificate and Mux onboarding. Widevine and PlayReady certificates are managed by Mux.

Set `MUX_DRM_PLAYBACK_ID` to the DRM-policy playback ID after Mux setup. The app then signs both the video token and DRM license token and supplies the appropriate Widevine, PlayReady, or FairPlay license URLs to the player. Without this variable, playback remains signed HLS without DRM and screenshots may still capture the video. DRM can block captures only on supported devices and capture paths; it is not universal protection.

## 6. Environment variables

Copy [`.env.example`](.env.example) to `.env.local` for local development. On Vercel, set the same names in **Project → Settings → Environment Variables** for Production (and Preview, if you use it).

| Name | Purpose |
| --- | --- |
| `ADMIN_MASTER_KEY` | What you type on the gate to open the ledger. Any long random string. Case-sensitive. |
| `JWT_SECRET` | Signs the session cookie. At least 32 random characters. |
| `IP_HASH_SALT` | Salt for the SHA-256 IP hash stored in audit logs and the rate limiter. |
| `DATABASE_URL` | Supabase Postgres URI. On Vercel, use the transaction pooler string (port **6543**) copied from **Supabase → Connect**. |
| `MUX_PLAYBACK_ID` | Signed playback id. Leave blank, with the other Mux vars, to test without video. |
| `MUX_DRM_PLAYBACK_ID` | Optional DRM-policy playback ID. Requires Mux DRM activation; takes precedence over `MUX_PLAYBACK_ID`. |
| `MUX_SIGNING_KEY_ID` | Mux signing key id. |
| `MUX_SIGNING_PRIVATE_KEY` | Mux private key, base64 or PEM. |
| `VIDEO_TEST_MODE` | Optional. `true` forces the no-video placeholder even when the Mux vars are set. |

Generate secrets with `openssl rand -base64 32`. Do not prefix any of these with `NEXT_PUBLIC_`. Do not commit `.env` or `.env.local`.

The session cookie is `HttpOnly`, `SameSite=Strict`, and `Secure` in production. Admin sessions last 2 hours. A sponsor session lasts until that key's `expires_at`.

## 7. Run it locally

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Enter a sponsor code or `ADMIN_MASTER_KEY`.

`npm run build` is what Vercel runs. It does not need a live database at build time.

## 8. Deploy on Vercel

1. Push this repository to GitHub.
2. Import the project in Vercel. Framework preset: Next.js. Build command: `npm run build`.
3. Add every variable from the table above. For `DATABASE_URL`, open **Supabase → Connect**, choose the **transaction pooler** (port **6543**), and paste that URI. The session pooler (5432) and the direct connection are the wrong strings for Vercel.
4. Deploy.
5. Enter the admin key, then **ISSUE KEY** (or use the Table Editor) to provision real sponsors.

This repository does not deploy itself.

## How the clock works

- **UNUSED:** `remaining_ms = access_minutes × 60000`, `expires_at` is empty. Time does not pass.
- **First entry:** `expires_at = now + remaining_ms`. A 2-minute key and a 120-hour key use the same rule.
- **KILL ACCESS:** the leftover milliseconds are stored in `remaining_ms`, `expires_at` is cleared, and `revoked` is set. If nothing is left, the key expires instead of pausing.
- **RESTORE ACCESS:** an `UNUSED` key stays on standby. An `ACTIVE` key gets `expires_at = now + remaining_ms`. A zero remainder expires for good.
- **Expiry:** once `now` passes `expires_at`, the key becomes `EXPIRED` and always opens **OBSERVATION CLOSED.**

The database clock is the source of truth. The screening room heartbeats every 30 seconds and when the tab becomes visible. A newer login invalidates the older session on that session's next heartbeat.

## Tests

```bash
npm test
```

Covers the timer (kill, restore, expiry, 2-minute activation, hand-edited `remaining_ms` / `expires_at`), countdown formatting for short and 120-hour windows, key generation, and the 5-per-minute rate-limit window.
