import { setupServer } from "msw/node";

/** Shared MSW server for unit/integration tests. Handlers are added per-test. */
export const server = setupServer();
