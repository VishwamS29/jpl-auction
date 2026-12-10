-- =====================================================================
-- Upgrade 002 (2026-12-10): registration is closed until the admin opens it.
-- Run once, after 001 and before re-running schema.sql. Closes both forms
-- now; open them from Admin → Settings when you are ready.
-- =====================================================================

alter table public.settings alter column player_registration_open set default false;
alter table public.settings alter column team_registration_open set default false;
update public.settings set player_registration_open = false, team_registration_open = false where id = 1;
