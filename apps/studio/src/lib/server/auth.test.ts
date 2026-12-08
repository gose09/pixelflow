import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assetTokenAllows, authEnabled, createAssetToken, createSessionToken, createUser, loadUsers, loginBlocked, recordLogin, saveUsers,
  userFromToken, verifyPassword,
} from "./auth";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "sf-auth-"));
  process.env.STUDIOFLOW_DATA_DIR = dir;
  delete process.env.STUDIOFLOW_ALLOW_REMOTE;
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("accounts", () => {
  it("is off until an account exists, and always on with remote access", async () => {
    expect(await authEnabled()).toBe(false);
    process.env.STUDIOFLOW_ALLOW_REMOTE = "1";
    expect(await authEnabled()).toBe(true);
    delete process.env.STUDIOFLOW_ALLOW_REMOTE;
  });

  it("hashes passwords and validates inputs", async () => {
    const u = await createUser({ username: "Marie", name: "Marie", password: "motdepasse1", role: "admin" });
    expect(u.username).toBe("marie");
    expect(u.passwordHash).not.toContain("motdepasse1");
    expect(await verifyPassword("motdepasse1", u.passwordHash)).toBe(true);
    expect(await verifyPassword("mauvais", u.passwordHash)).toBe(false);
    await expect(createUser({ username: "marie", name: "x", password: "motdepasse1", role: "editor" })).rejects.toThrow(/existe/);
    await expect(createUser({ username: "../x", name: "x", password: "motdepasse1", role: "editor" })).rejects.toThrow();
    await expect(createUser({ username: "paul", name: "x", password: "court", role: "editor" })).rejects.toThrow(/8 caractères/);
    expect(await authEnabled()).toBe(true);
  });

  it("signs sessions and revokes them when the session version changes", async () => {
    const [u] = await loadUsers();
    const token = await createSessionToken(u!);
    expect((await userFromToken(token))?.id).toBe(u!.id);
    expect(await userFromToken(`${token}x`)).toBeNull();
    const [body, mac] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ u: u!.id, v: 1, e: Date.now() + 1e9 })).toString("base64url");
    expect(await userFromToken(`${forged}.${mac}`)).toBeNull();
    void body;
    await saveUsers([{ ...u!, sessionVersion: u!.sessionVersion + 1 }]);
    expect(await userFromToken(token)).toBeNull();
  });

  it("asset tokens are scoped to one project", async () => {
    const t = await createAssetToken("prj_a");
    expect(await assetTokenAllows(t, "prj_a")).toBe(true);
    expect(await assetTokenAllows(t, "prj_b")).toBe(false);
    expect(await assetTokenAllows(null, "prj_a")).toBe(false);
  });

  it("slows down repeated failed logins", () => {
    for (let i = 0; i < 4; i++) recordLogin("1.2.3.4", false);
    expect(loginBlocked("1.2.3.4")).toBe(0);
    recordLogin("1.2.3.4", false);
    expect(loginBlocked("1.2.3.4")).toBeGreaterThan(0);
    recordLogin("1.2.3.4", true);
    expect(loginBlocked("1.2.3.4")).toBe(0);
  });
});
