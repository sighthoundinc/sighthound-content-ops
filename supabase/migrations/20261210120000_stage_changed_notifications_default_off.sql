-- Additive. New accounts no longer get a bell entry for stage changes they made
-- themselves. Existing users keep their saved choice (no rows are touched).
alter table public.notification_preferences
  alter column notify_on_stage_changed set default false;
