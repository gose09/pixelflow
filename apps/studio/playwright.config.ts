import { defineConfig } from "@playwright/test";
import os from "node:os";
import path from "node:path";

const dataDir = path.join(os.tmpdir(), `studioflow-e2e-${process.pid}`);

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:3100", viewport: { width: 1600, height: 950 }, trace: "off" },
  webServer: {
    command: "npx next build && npx next start -H 127.0.0.1 -p 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    timeout: 240_000,
    // No ambient key: the assistant shows its connection screen.
    env: { STUDIOFLOW_DATA_DIR: dataDir, ANTHROPIC_API_KEY: "" },
  },
});
