-- Testing Room: sponsor pre-access schema
-- Run this once in the Supabase SQL editor (or via the Supabase CLI).
--
-- Manual entry: insert a row with only sponsor_name. code is generated,
-- status defaults to UNUSED, and the window does not start until the sponsor
-- enters the key. Set access_minutes to control the length (default 7200 = 120h;
-- use 2 for a two-minute test). Typing a code yourself is allowed; it is
-- uppercased and must match TR-XXXX-XXXX (Crockford, no 0/O/1/I/L).
-- Do not edit tracked_remaining_ms or tracked_expires_at. Those exist so the
-- app can tell that you changed remaining_ms or expires_at by hand.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- sponsor_keys
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS sponsor_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(14),
  sponsor_name text NOT NULL,
  status varchar(12) NOT NULL DEFAULT 'UNUSED',
  access_minutes integer NOT NULL DEFAULT 7200,
  remaining_ms bigint NOT NULL DEFAULT 432000000,
  expires_at timestamptz,
  activated_at timestamptz,
  revoked boolean NOT NULL DEFAULT FALSE,
  views integer NOT NULL DEFAULT 0,
  last_device text DEFAULT '—',
  current_session_jti text,
  tracked_remaining_ms bigint NOT NULL DEFAULT 432000000,
  tracked_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

-- Crockford base32 with ambiguous 0/O/1/I/L removed.
-- O, I, and L are already outside Crockford; 0 and 1 are removed as well.
-- 23456789ABCDEFGHJKMNPQRSTVWXYZ (30 characters). Must match lib/keys.ts.

-- Supabase installs pgcrypto in the extensions schema, not public.
-- search_path must include extensions or gen_random_bytes is invisible.
-- pg_catalog (gen_random_uuid, get_byte, NOW) stays on the path implicitly.
CREATE OR REPLACE FUNCTION generate_sponsor_code()
RETURNS varchar
LANGUAGE plpgsql
VOLATILE
SET search_path = public, extensions
AS $$
DECLARE
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTVWXYZ';
  raw bytea;
  b int;
  body text;
  candidate varchar;
  attempts int := 0;
BEGIN
  LOOP
    body := '';
    -- 8 characters. Reject bytes >= 240 so modulo 30 is unbiased (256 % 30 = 16).
    WHILE length(body) < 8 LOOP
      raw := gen_random_bytes(1);
      b := get_byte(raw, 0);
      IF b < 240 THEN
        body := body || substr(alphabet, (b % 30) + 1, 1);
      END IF;
    END LOOP;
    candidate := 'TR-' || substr(body, 1, 4) || '-' || substr(body, 5, 4);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM sponsor_keys WHERE code = candidate);
    attempts := attempts + 1;
    IF attempts >= 25 THEN
      RAISE EXCEPTION 'could not generate a unique sponsor code';
    END IF;
  END LOOP;
  RETURN candidate;
END;
$$;

ALTER TABLE sponsor_keys
  ALTER COLUMN code SET DEFAULT generate_sponsor_code();

CREATE OR REPLACE FUNCTION sponsor_keys_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.sponsor_name IS NULL OR btrim(NEW.sponsor_name) = '' THEN
    RAISE EXCEPTION 'sponsor_name is required';
  END IF;
  NEW.sponsor_name := btrim(NEW.sponsor_name);

  IF NEW.access_minutes IS NULL THEN
    NEW.access_minutes := 7200;
  END IF;

  IF NEW.status IS NULL OR btrim(NEW.status) = '' THEN
    NEW.status := 'UNUSED';
  ELSE
    NEW.status := upper(btrim(NEW.status));
  END IF;

  IF NEW.revoked IS NULL THEN
    NEW.revoked := FALSE;
  END IF;

  -- Omitted, NULL, or blank code → generate. A typed code is uppercased.
  -- Defaults do not replace an explicit NULL, so the trigger covers the
  -- Supabase Table Editor both ways.
  IF NEW.code IS NULL OR btrim(NEW.code) = '' THEN
    NEW.code := generate_sponsor_code();
  ELSE
    NEW.code := upper(btrim(NEW.code));
  END IF;

  -- Duration → remaining clock. Insert always derives remaining_ms.
  -- Editing access_minutes on an UNUSED key does too. ACTIVE keys keep
  -- their running expires_at until someone edits expires_at or remaining_ms.
  -- OLD is not referenced on INSERT (it does not exist).
  IF TG_OP = 'INSERT' THEN
    NEW.remaining_ms := NEW.access_minutes::bigint * 60000;
    NEW.tracked_remaining_ms := NEW.remaining_ms;
    NEW.tracked_expires_at := NEW.expires_at;
  ELSIF NEW.status = 'UNUSED' AND NEW.access_minutes IS DISTINCT FROM OLD.access_minutes THEN
    NEW.remaining_ms := NEW.access_minutes::bigint * 60000;
    NEW.tracked_remaining_ms := NEW.remaining_ms;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sponsor_keys_before_write ON sponsor_keys;
CREATE TRIGGER sponsor_keys_before_write
BEFORE INSERT OR UPDATE
ON sponsor_keys
FOR EACH ROW
EXECUTE FUNCTION sponsor_keys_before_write();

CREATE OR REPLACE FUNCTION sponsor_keys_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sponsor_keys_set_updated_at ON sponsor_keys;
CREATE TRIGGER sponsor_keys_set_updated_at
BEFORE UPDATE ON sponsor_keys
FOR EACH ROW
EXECUTE FUNCTION sponsor_keys_set_updated_at();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sponsor_keys_code_format'
  ) THEN
    ALTER TABLE sponsor_keys
      ADD CONSTRAINT sponsor_keys_code_format
      CHECK (code ~ '^TR-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sponsor_keys_code_not_null'
  ) THEN
    ALTER TABLE sponsor_keys
      ALTER COLUMN code SET NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sponsor_keys_status_check'
  ) THEN
    ALTER TABLE sponsor_keys
      ADD CONSTRAINT sponsor_keys_status_check
      CHECK (status IN ('UNUSED', 'ACTIVE', 'EXPIRED'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sponsor_keys_remaining_nonnegative'
  ) THEN
    ALTER TABLE sponsor_keys
      ADD CONSTRAINT sponsor_keys_remaining_nonnegative
      CHECK (remaining_ms >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sponsor_keys_views_nonnegative'
  ) THEN
    ALTER TABLE sponsor_keys
      ADD CONSTRAINT sponsor_keys_views_nonnegative
      CHECK (views >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sponsor_keys_name_not_blank'
  ) THEN
    ALTER TABLE sponsor_keys
      ADD CONSTRAINT sponsor_keys_name_not_blank
      CHECK (btrim(sponsor_name) <> '');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sponsor_keys_access_minutes_positive'
  ) THEN
    ALTER TABLE sponsor_keys
      ADD CONSTRAINT sponsor_keys_access_minutes_positive
      CHECK (access_minutes > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sponsor_keys_code_key'
  ) THEN
    ALTER TABLE sponsor_keys
      ADD CONSTRAINT sponsor_keys_code_key UNIQUE (code);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS sponsor_keys_status_idx ON sponsor_keys (status);
CREATE INDEX IF NOT EXISTS sponsor_keys_revoked_idx ON sponsor_keys (revoked);
CREATE INDEX IF NOT EXISTS sponsor_keys_session_idx ON sponsor_keys (current_session_jti);

COMMENT ON TABLE sponsor_keys IS
  'Sponsor pre-access keys. Insert sponsor_name only to mint a key; leave code blank.';
COMMENT ON COLUMN sponsor_keys.code IS
  'Optional on insert. Blank generates TR-XXXX-XXXX. Typed codes are uppercased and checked (no 0, O, 1, I, L).';
COMMENT ON COLUMN sponsor_keys.sponsor_name IS
  'Required. Person, company, or team. This is the only column you must fill in the Table Editor.';
COMMENT ON COLUMN sponsor_keys.status IS
  'UNUSED until first entry, then ACTIVE, then EXPIRED. Leave this alone when adding a row.';
COMMENT ON COLUMN sponsor_keys.access_minutes IS
  'Window length in minutes. Default 7200 (120 hours). Set to 2 for a two-minute test key. On insert, and whenever this changes while status is UNUSED, remaining_ms is rewritten to access_minutes * 60000. Must be > 0.';
COMMENT ON COLUMN sponsor_keys.remaining_ms IS
  'Derived from access_minutes while UNUSED. Frozen remainder while revoked. On an ACTIVE key, editing this moves expires_at to NOW() + remaining_ms on the next heartbeat.';
COMMENT ON COLUMN sponsor_keys.expires_at IS
  'Deadline while ACTIVE and not revoked. NULL on standby and while access is paused. Editing this on an ACTIVE key is picked up on the next heartbeat. First activation sets it to NOW() + remaining_ms.';
COMMENT ON COLUMN sponsor_keys.tracked_remaining_ms IS
  'Internal. Do not edit. Last remaining_ms written by the server or the duration trigger. A difference means you edited remaining_ms by hand.';
COMMENT ON COLUMN sponsor_keys.tracked_expires_at IS
  'Internal. Do not edit. Last expires_at written by the server. A difference means you edited expires_at by hand.';
COMMENT ON COLUMN sponsor_keys.activated_at IS
  'Set by the server on first valid entry. Leave null when adding a sponsor.';
COMMENT ON COLUMN sponsor_keys.revoked IS
  'TRUE pauses a key (KILL ACCESS) and freezes remaining_ms. The server finishes the freeze on the next read if expires_at is still set.';
COMMENT ON COLUMN sponsor_keys.views IS
  'How many times the key has been entered successfully.';
COMMENT ON COLUMN sponsor_keys.last_device IS
  'Latest parsed OS // BROWSER string. Server-maintained.';
COMMENT ON COLUMN sponsor_keys.current_session_jti IS
  'Latest sponsor session id. A newer login invalidates the previous session. Leave null.';

-- ---------------------------------------------------------------------------
-- audit_logs
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sponsor_key_id uuid REFERENCES sponsor_keys (id) ON DELETE SET NULL,
  event_type varchar(32) NOT NULL,
  device_info text,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'audit_logs_event_type_check'
  ) THEN
    ALTER TABLE audit_logs
      ADD CONSTRAINT audit_logs_event_type_check
      CHECK (event_type IN (
        'ACTIVATED',
        'PLAYBACK_START',
        'HEARTBEAT',
        'REVOKED',
        'RESTORED',
        'EXPIRED',
        'INVALID_ATTEMPT'
      ));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS audit_logs_sponsor_idx ON audit_logs (sponsor_key_id);
CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_event_type_idx ON audit_logs (event_type);

COMMENT ON TABLE audit_logs IS
  'Anti-piracy events. ip_hash is a salted SHA-256 of the client IP, not the raw address.';
COMMENT ON COLUMN audit_logs.sponsor_key_id IS
  'Null for INVALID_ATTEMPT when the code does not exist.';

-- ---------------------------------------------------------------------------
-- auth_rate_limits (serverless verifier: 5 attempts / minute / IP hash)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  ip_hash text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT NOW(),
  attempts integer NOT NULL DEFAULT 0
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'auth_rate_limits_attempts_nonnegative'
  ) THEN
    ALTER TABLE auth_rate_limits
      ADD CONSTRAINT auth_rate_limits_attempts_nonnegative
      CHECK (attempts >= 0);
  END IF;
END $$;

COMMENT ON TABLE auth_rate_limits IS
  'DB-backed limiter for POST /api/auth/verify. Keyed by the same salted IP hash as audit logs.';

-- ---------------------------------------------------------------------------
-- Lock the public API. The app connects as postgres (DATABASE_URL) and
-- bypasses RLS. The anon and authenticated roles get nothing.
-- ---------------------------------------------------------------------------

ALTER TABLE sponsor_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_rate_limits ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE sponsor_keys FROM anon;
    REVOKE ALL ON TABLE audit_logs FROM anon;
    REVOKE ALL ON TABLE auth_rate_limits FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE sponsor_keys FROM authenticated;
    REVOKE ALL ON TABLE audit_logs FROM authenticated;
    REVOKE ALL ON TABLE auth_rate_limits FROM authenticated;
  END IF;
END $$;
