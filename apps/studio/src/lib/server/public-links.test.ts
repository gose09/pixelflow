import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLink, forgetProjectLinks, listLinks, resolveLink, revokeLink } from "./public-links";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "sf-links-"));
  process.env.STUDIOFLOW_DATA_DIR = dir;
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("public preview links", () => {
  it("create, resolve, revoke", async () => {
    const a = await createLink({ projectId: "p1", days: 7, label: "Prospect" });
    const b = await createLink({ projectId: "p1", days: null });
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(a.token).not.toBe(b.token);
    expect(b.expiresAt).toBeNull();
    expect((await resolveLink(a.token))?.projectId).toBe("p1");
    expect(await resolveLink("x".repeat(32))).toBeNull();
    expect(await resolveLink("../../etc")).toBeNull();
    expect(await listLinks("p1")).toHaveLength(2);
    expect(await revokeLink("p2", a.token)).toBe(false); // another project's link
    expect(await revokeLink("p1", a.token)).toBe(true);
    expect(await resolveLink(a.token)).toBeNull();
    await forgetProjectLinks("p1");
    expect(await resolveLink(b.token)).toBeNull();
  });

  it("expired links stop working", async () => {
    const l = await createLink({ projectId: "p3", days: 1 });
    const now = Date.now;
    Date.now = () => now() + 2 * 86_400_000;
    try {
      expect(await resolveLink(l.token)).toBeNull();
      expect(await listLinks("p3")).toEqual([]);
    } finally {
      Date.now = now;
    }
  });
});
