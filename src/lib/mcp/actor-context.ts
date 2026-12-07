import { AsyncLocalStorage } from "node:async_hooks";

import type { AuthenticatedRequestContext } from "@/lib/server-permissions";

// Server-only: lets server code (MCP write tools, bulk blog edit) call existing
// API route handlers as an already-authenticated actor. HTTP requests can
// never set it.
const mcpActorStorage = new AsyncLocalStorage<AuthenticatedRequestContext>();

export function runAsMcpActor<T>(
  context: AuthenticatedRequestContext,
  run: () => Promise<T>
) {
  return mcpActorStorage.run(context, run);
}

export function getMcpActorContext() {
  return mcpActorStorage.getStore() ?? null;
}
