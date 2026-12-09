import { AsyncLocalStorage } from "node:async_hooks";

import type { AuthenticatedRequestContext } from "@/lib/server-permissions";

// Server-only: lets server code (MCP write tools, bulk blog edit) call existing
// API route handlers as an already-authenticated actor. HTTP requests can
// never set it.
type McpActorStore = {
  context: AuthenticatedRequestContext;
  fromMcpTool: boolean;
};
const mcpActorStorage = new AsyncLocalStorage<McpActorStore>();

// fromMcpTool is true only for calls made by the Claude connector's write
// tools. Other server callers (for example the dashboard bulk edit) keep the
// app's full rules.
export function runAsMcpActor<T>(
  context: AuthenticatedRequestContext,
  run: () => Promise<T>,
  options: { fromMcpTool?: boolean } = {}
) {
  return mcpActorStorage.run(
    { context, fromMcpTool: options.fromMcpTool === true },
    run
  );
}

export function getMcpActorContext() {
  return mcpActorStorage.getStore()?.context ?? null;
}

export function isMcpToolCall() {
  return mcpActorStorage.getStore()?.fromMcpTool === true;
}
