-- ---------------------------------------------------------------------------
-- VOID·SPACE — Row-Level Security policies and runtime grants
-- (SRS §3.5 "Multi-Tenancy Strategy", §5.3 "Row-Level Security Summary",
--  FR-1.6, FR-13.3, NFR-SEC.5)
--
-- Applied by `pnpm db:rls` AFTER every migration, and safe to run repeatedly.
--
-- Statement separator: a line that contains only the "@statement" marker
-- (two dashes, a space, then the word). scripts/apply-rls.mjs uses it to execute
-- each chunk separately; the whole file is also valid `psql -f` input.
--
-- Security model
-- --------------
--   void_app        runtime role for api + worker. Every tenant-scoped table is
--                   protected by a policy comparing `tenant_id` to the session
--                   variable `app.current_tenant_id`, which the application sets
--                   inside a transaction (`withTenant()` in src/tenant.ts).
--                   The setting is read *without* the missing_ok flag, so a query
--                   that forgets to establish tenant context fails loudly instead
--                   of silently returning rows.
--   void_platform   SuperAdmin/administrative role (BYPASSRLS). It holds
--                   privileges ONLY on tenants, roles, users, user_roles and
--                   wallets — never on Asset, AssetVersion, AISuggestion,
--                   ReviewDecision, ReviewComment, License, ApiKey, Notification,
--                   Job or AuditLog (§5.3). Its use is narrow and audited:
--                   identity resolution at login, workspace listing, SuperAdmin
--                   tenant administration and the protected platform console tables.
--   <owner>         schema owner used only for DDL (migrations, RLS apply).
-- ---------------------------------------------------------------------------

-- @statement
GRANT USAGE ON SCHEMA public TO void_app, void_platform;

-- @statement
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO void_app;

-- @statement
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO void_app;

-- @statement
-- The platform role starts from a clean slate every run, then gets its narrow set.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM void_platform;

-- @statement
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE tenants TO void_platform;

-- @statement
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE roles TO void_platform;

-- @statement
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE users TO void_platform;

-- @statement
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE user_roles TO void_platform;

-- @statement
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE wallets TO void_platform;

-- @statement
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE invites TO void_platform;

-- @statement
-- Central authority is separate from tenant roles. The blanket runtime grant and
-- platform reset above must never expose MFA credentials or remove console access.
REVOKE ALL ON platform_access, platform_console_sessions, platform_events FROM PUBLIC, void_app;

-- @statement
GRANT SELECT, INSERT, UPDATE, DELETE ON platform_access, platform_console_sessions TO void_platform;

-- @statement
GRANT SELECT, INSERT ON platform_events TO void_platform;

-- @statement
-- FR-13.3 — the audit log is append-only for the runtime role: UPDATE and DELETE
-- are revoked at the database-permission level, not merely avoided in code.
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE audit_logs FROM void_app;

-- @statement
GRANT SELECT, INSERT ON TABLE audit_logs TO void_app;

-- @statement
-- Tenant isolation on every tenant-scoped table (§5.3). FORCE makes the owner
-- subject to the policy too, so accidental owner-context reads cannot leak.
--
-- Four tables are deliberately ABSENT from this list: they are public by
-- construction. `public_lesson_entries` contains only discoverable lesson metadata,
-- never private sources, drafts or answer keys. `public_catalog_entries` is the marketplace
-- projection (§6.1), and `asset_likes` / `asset_comments` are the engagement written
-- against it. A visitor in one workspace has to be able to like or discuss an asset
-- belonging to another — that is what a marketplace is — so a `tenant_id` policy would
-- make the feature impossible rather than safe. Their `tenant_id` columns record the
-- ACTOR's workspace for attribution and abuse handling; they are not isolation keys.
--
-- Adding either engagement table to the array below would break cross-workspace
-- engagement with a silent failure (an insert rejected by WITH CHECK) rather than an
-- obvious one. The compensating control is in code, not here: the API takes the actor
-- from the authenticated session and never from the request body.
DO $$
DECLARE
  target_table text;
  tenant_tables text[] := ARRAY[
    'harness_steps','harness_approvals','harness_outbox','harness_artifacts','harness_usage','harness_feedback',
    'learning_threads', 'learning_folders', 'learning_agent_runs', 'learning_agent_events', 'learning_source_collections', 'learning_annotation_revisions',
    'lesson_plans', 'lesson_plan_releases', 'lesson_shares', 'lesson_grants', 'lesson_studies',
    'learning_sources',
    'learning_classes',
    'learning_class_members',
    'learning_assignments',
    'learning_program_units',
    'learning_tasks',
    'users',
    'user_roles',
    'wallets',
    'invites',
    'tenant_settings',
    'webhooks',
    'assets',
    'asset_versions',
    'ai_suggestions',
    'review_decisions',
    'review_comments',
    'licenses',
    'api_keys',
    'notifications',
    'audit_logs',
    'jobs',
    'sessions',
    'lessons',
    'lesson_attempts',
    'skill_credentials',
    'courses',
    'course_lessons',
    'course_enrollments',
    'spatial_rooms',
    'spatial_participants',
    'iot_devices',
    'device_telemetry',
    'digital_twins',
    'simulation_scenarios',
    'scenario_attempts',
    'experience_runs',
    'lesson_progress',
    'experience_events',
    'field_guides',
    'field_guide_runs',
    'venture_plans',
    'orders',
    'entitlements',
    'royalty_ledgers'
  ];
BEGIN
  FOREACH target_table IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', target_table);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', target_table);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', target_table || '_tenant_isolation', target_table);
    EXECUTE format(
      'CREATE POLICY %I ON %I '
      'USING (tenant_id = current_setting(''app.current_tenant_id'')::uuid) '
      'WITH CHECK (tenant_id = current_setting(''app.current_tenant_id'')::uuid)',
      target_table || '_tenant_isolation',
      target_table
    );
  END LOOP;
END
$$;

-- @statement
-- `tenants` itself carries no tenant_id (§5.3), but the runtime role may only
-- ever see the tenant it is currently acting as. Cross-tenant administration
-- (workspace switcher, SuperAdmin console) goes through void_platform.
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;

-- @statement
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;

-- @statement
DROP POLICY IF EXISTS tenants_active_only ON tenants;

-- @statement
CREATE POLICY tenants_active_only ON tenants
  USING (id = current_setting('app.current_tenant_id')::uuid)
  WITH CHECK (id = current_setting('app.current_tenant_id')::uuid);

-- @statement
-- `roles` is a fixed platform-defined lookup table with no tenant data (§5.3),
-- so it is intentionally left without a policy; void_app only ever reads it.
GRANT SELECT ON TABLE roles TO void_app;

-- @statement
-- Runtime action history is append-only. Parent-run cleanup still cascades.
REVOKE UPDATE, DELETE ON TABLE experience_events FROM void_app;

-- @statement
-- Helpful diagnostics: how many policies protect each table after this run.
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced,
  count(p.polname) AS policy_count
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_policy p ON p.polrelid = c.oid
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
GROUP BY c.relname, c.relrowsecurity, c.relforcerowsecurity
ORDER BY c.relname;

-- @statement
REVOKE ALL ON harness_governance FROM PUBLIC, void_app;
-- @statement
GRANT SELECT,INSERT,UPDATE,DELETE ON harness_governance TO void_platform;
-- @statement
GRANT SELECT,UPDATE ON harness_outbox TO void_platform;
-- @statement
CREATE OR REPLACE FUNCTION harness_configuration() RETURNS TABLE(id uuid,kind varchar,status varchar,payload jsonb) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$ SELECT id,kind,status,payload FROM harness_governance WHERE kind IN ('provider','release') AND status IN ('active','canary') $$;
-- @statement
REVOKE ALL ON FUNCTION harness_configuration() FROM PUBLIC;
-- @statement
GRANT EXECUTE ON FUNCTION harness_configuration() TO void_app,void_platform;
-- @statement
CREATE OR REPLACE FUNCTION harness_consented_feedback() RETURNS TABLE(id uuid,owner_id uuid,artifact_id uuid,reason varchar,correction varchar,created_at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$ SELECT id,owner_id,artifact_id,reason,correction,created_at FROM harness_feedback WHERE consent=true AND revoked_at IS NULL $$;
-- @statement
REVOKE ALL ON FUNCTION harness_consented_feedback() FROM PUBLIC;
-- @statement
GRANT EXECUTE ON FUNCTION harness_consented_feedback() TO void_platform;
-- @statement
CREATE OR REPLACE FUNCTION harness_capacity(channel text) RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$ SELECT count(*) FROM harness_usage WHERE status='reserved' AND expires_at>now() AND (CASE WHEN channel='image' THEN provider='image' ELSE provider<>'image' END) $$;
-- @statement
REVOKE ALL ON FUNCTION harness_capacity(text) FROM PUBLIC;
-- @statement
GRANT EXECUTE ON FUNCTION harness_capacity(text) TO void_app;

-- @statement
GRANT SELECT ON harness_usage,harness_feedback,harness_governance TO void_harness_reader;
-- @statement
ALTER FUNCTION harness_configuration() OWNER TO void_harness_reader;
-- @statement
ALTER FUNCTION harness_consented_feedback() OWNER TO void_harness_reader;
-- @statement
ALTER FUNCTION harness_capacity(text) OWNER TO void_harness_reader;
-- @statement
GRANT SELECT ON harness_steps TO void_harness_reader;
-- @statement
CREATE OR REPLACE FUNCTION harness_recoverable_steps() RETURNS TABLE(id uuid,tenant_id uuid,owner_id uuid,run_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$ SELECT id,tenant_id,owner_id,run_id FROM harness_steps WHERE (status='running' AND lease_until<now()) OR (status='awaiting_approval' AND expires_at<now()) ORDER BY created_at LIMIT 100 $$;
-- @statement
REVOKE ALL ON FUNCTION harness_recoverable_steps() FROM PUBLIC;
-- @statement
GRANT EXECUTE ON FUNCTION harness_recoverable_steps() TO void_platform;
-- @statement
ALTER FUNCTION harness_recoverable_steps() OWNER TO void_harness_reader;
-- @statement
CREATE OR REPLACE FUNCTION harness_metrics() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$ SELECT jsonb_build_object('attempts',count(*),'succeeded',count(*) FILTER (WHERE status='succeeded'),'failed',count(*) FILTER (WHERE status='failed'),'active',count(*) FILTER (WHERE status='reserved' AND expires_at>now()),'completionTokens',coalesce(sum(output_tokens),0),'averageActiveMs',coalesce(avg(elapsed_ms) FILTER (WHERE status<>'reserved'),0)) FROM harness_usage WHERE created_at>now()-interval '7 days' $$;
-- @statement
REVOKE ALL ON FUNCTION harness_metrics() FROM PUBLIC;
-- @statement
GRANT EXECUTE ON FUNCTION harness_metrics() TO void_platform;
-- @statement
ALTER FUNCTION harness_metrics() OWNER TO void_harness_reader;

-- @statement
REVOKE UPDATE, DELETE ON harness_approvals FROM void_app;
