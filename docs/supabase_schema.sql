-- Standalone migration script for calibra isolated tables.
-- Safe to run on a shared Supabase Postgres instance alongside other projects.
-- Configure Vercel env vars: SUPABASE_URL, SUPABASE_API_KEY, CALIBRA_SERVER_DB_SECRET

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS calibra_internal;
REVOKE ALL ON SCHEMA calibra_internal FROM PUBLIC;
GRANT USAGE ON SCHEMA calibra_internal TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS calibra_internal.app_config (
  key text PRIMARY KEY,
  secret_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE calibra_internal.app_config FROM PUBLIC, anon, authenticated;
ALTER TABLE calibra_internal.app_config ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION calibra_internal.verify_server_secret()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  provided text;
  expected_hash text;
BEGIN
  provided := coalesce(current_setting('request.headers', true)::jsonb ->> 'x-calibra-server-secret', '');
  IF provided = '' THEN
    RETURN false;
  END IF;
  SELECT secret_hash INTO expected_hash
  FROM calibra_internal.app_config
  WHERE key = 'server_secret'
  LIMIT 1;
  IF expected_hash IS NULL THEN
    RETURN false;
  END IF;
  RETURN encode(extensions.digest(convert_to(provided, 'UTF8'), 'sha256'), 'hex') = expected_hash;
END;
$$;

REVOKE ALL ON FUNCTION calibra_internal.verify_server_secret() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION calibra_internal.verify_server_secret() TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.calibra_workspaces (
  id text PRIMARY KEY,
  version int NOT NULL DEFAULT 1,
  cycle_name text NOT NULL,
  selected_employee_id text NOT NULL,
  policy jsonb NOT NULL,
  ladders jsonb NOT NULL,
  bias_lexicon jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.calibra_managers (
  workspace_id text NOT NULL REFERENCES public.calibra_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  name text NOT NULL,
  department text NOT NULL,
  title text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.calibra_employees (
  workspace_id text NOT NULL REFERENCES public.calibra_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  name text NOT NULL,
  role_title text NOT NULL,
  department text NOT NULL,
  current_level text NOT NULL,
  target_level text NOT NULL,
  manager_id text NOT NULL,
  base_salary_eur numeric(12, 2) NOT NULL,
  proposed_rating int NOT NULL,
  final_rating int NOT NULL,
  promotion_proposed boolean NOT NULL DEFAULT false,
  packet_status text NOT NULL DEFAULT 'NEEDS_EVIDENCE_REWRITE',
  locked_by text,
  locked_at text,
  submitted_by text,
  submitted_at text,
  raw_evidence_text text NOT NULL DEFAULT '',
  manager_summary text NOT NULL DEFAULT '',
  claims jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order int NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.calibra_audit_log (
  workspace_id text NOT NULL REFERENCES public.calibra_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  timestamp text NOT NULL,
  actor text NOT NULL,
  actor_name text NOT NULL,
  workflow text NOT NULL,
  summary text NOT NULL,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.calibra_outbox (
  workspace_id text NOT NULL REFERENCES public.calibra_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  timestamp text NOT NULL,
  channel text NOT NULL,
  recipient text NOT NULL,
  subject text NOT NULL,
  body_preview text NOT NULL,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  delivery_status text NOT NULL,
  workflow text NOT NULL,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.calibra_rate_limits (
  key text PRIMARY KEY,
  window_hits bigint[] NOT NULL DEFAULT '{}'::bigint[],
  day_key text NOT NULL,
  day_count int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.calibra_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calibra_managers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calibra_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calibra_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calibra_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calibra_rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS calibra_workspaces_policy ON public.calibra_workspaces;
CREATE POLICY calibra_workspaces_policy ON public.calibra_workspaces
  FOR ALL USING (calibra_internal.verify_server_secret())
  WITH CHECK (calibra_internal.verify_server_secret());

DROP POLICY IF EXISTS calibra_managers_policy ON public.calibra_managers;
CREATE POLICY calibra_managers_policy ON public.calibra_managers
  FOR ALL USING (calibra_internal.verify_server_secret())
  WITH CHECK (calibra_internal.verify_server_secret());

DROP POLICY IF EXISTS calibra_employees_policy ON public.calibra_employees;
CREATE POLICY calibra_employees_policy ON public.calibra_employees
  FOR ALL USING (calibra_internal.verify_server_secret())
  WITH CHECK (calibra_internal.verify_server_secret());

DROP POLICY IF EXISTS calibra_audit_log_policy ON public.calibra_audit_log;
CREATE POLICY calibra_audit_log_policy ON public.calibra_audit_log
  FOR ALL USING (calibra_internal.verify_server_secret())
  WITH CHECK (calibra_internal.verify_server_secret());

DROP POLICY IF EXISTS calibra_outbox_policy ON public.calibra_outbox;
CREATE POLICY calibra_outbox_policy ON public.calibra_outbox
  FOR ALL USING (calibra_internal.verify_server_secret())
  WITH CHECK (calibra_internal.verify_server_secret());

DROP POLICY IF EXISTS calibra_rate_limits_policy ON public.calibra_rate_limits;
CREATE POLICY calibra_rate_limits_policy ON public.calibra_rate_limits
  FOR ALL USING (calibra_internal.verify_server_secret())
  WITH CHECK (calibra_internal.verify_server_secret());
