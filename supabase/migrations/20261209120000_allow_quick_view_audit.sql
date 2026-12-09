-- "View as team member" is now recorded: one row when an admin starts it and
-- one when they return, with the target in details. Additive.
alter table public.access_logs drop constraint if exists access_logs_event_type_check;
alter table public.access_logs add constraint access_logs_event_type_check
  check (event_type in ('login', 'dashboard_visit', 'mcp_tool_call', 'quick_view'));
-- tool_name stays null for non-MCP rows (access_logs_tool_name_check).

-- Rollback: re-add the constraint without 'quick_view' after deleting those rows.
