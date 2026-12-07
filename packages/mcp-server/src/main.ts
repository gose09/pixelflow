#!/usr/bin/env -S npx tsx
/**
 * stdio entry point. Data directory: STUDIOFLOW_DATA_DIR or ~/.studioflow/data
 * (the same as the studio). Logs go to stderr: stdout is the MCP channel.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { FileProjectRepository, defaultDataDir } from "@studioflow/storage";
import { createServer } from "./server";

const dataDir = defaultDataDir();
const server = createServer(new FileProjectRepository(dataDir));
await server.connect(new StdioServerTransport());
console.error(`[studioflow-mcp] ready (read-only) — data: ${dataDir}`);
