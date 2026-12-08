#!/usr/bin/env -S npx tsx
/**
 * stdio entry point. Data directory: STUDIOFLOW_DATA_DIR or ~/.studioflow/data
 * (the same as the studio). Logs go to stderr: stdout is the MCP channel.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { FileProjectRepository, defaultDataDir } from "@studioflow/storage";
import { createServer } from "./server";

const dataDir = defaultDataDir();
const readOnly = process.env.STUDIOFLOW_MCP_READONLY === "1";
const server = createServer(new FileProjectRepository(dataDir), { readOnly });
await server.connect(new StdioServerTransport());
console.error(`[studioflow-mcp] ready (${readOnly ? "read-only" : "read + edit"}) — data: ${dataDir}`);
