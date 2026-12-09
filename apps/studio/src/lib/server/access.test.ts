import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clientRule, forgetProject, forgetUser, projectAccess, setProjectAccess, sharedProjects } from "./access";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "sf-access-"));
  process.env.STUDIOFLOW_DATA_DIR = dir;
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

const client = { id: "u_client", role: "client" as const };
const q = new URLSearchParams();
const rule = (p: string, m = "GET", s = q) => clientRule(client, p, m, s);

describe("per-project access", () => {
  it("team members reach everything, clients only what is shared", async () => {
    expect(await projectAccess({ id: "a", role: "admin" }, "p1")).toBe("owner");
    expect(await projectAccess({ id: "e", role: "editor" }, "p1")).toBe("owner");
    expect(await projectAccess(null, "p1")).toBe("owner");
    expect(await projectAccess(client, "p1")).toBeNull();
    await setProjectAccess("p1", client.id, "viewer");
    await setProjectAccess("p2", client.id, "editor");
    expect(await projectAccess(client, "p1")).toBe("viewer");
    expect(await sharedProjects(client.id)).toEqual({ p1: "viewer", p2: "editor" });
  });

  it("viewer: live view and reading only", async () => {
    expect(await rule("/voir/p1")).toEqual({ allow: true });
    expect(await rule("/editor/p1")).toEqual({ allow: false, status: 403, redirect: "/voir/p1" });
    expect((await rule("/api/projects/p1")).allow).toBe(true);
    expect((await rule("/api/projects/p1", "PUT")).allow).toBe(false);
    expect((await rule("/api/projects/p1/presence", "POST")).allow).toBe(true);
    expect((await rule("/api/projects/p1/submissions")).allow).toBe(true);
    expect((await rule("/api/projects/p1/submissions", "DELETE")).allow).toBe(false);
    expect((await rule("/api/projects/p1/versions")).allow).toBe(false);
    expect((await rule("/api/auth/asset-token", "GET", new URLSearchParams({ projectId: "p1" }))).allow).toBe(true);
  });

  it("editor: edits the content, not the project itself", async () => {
    expect((await rule("/editor/p2")).allow).toBe(true);
    expect((await rule("/api/projects/p2", "PUT")).allow).toBe(true);
    expect((await rule("/api/projects/p2/assets", "POST")).allow).toBe(true);
    expect((await rule("/api/projects/p2/versions", "POST")).allow).toBe(true);
    expect((await rule("/api/projects/p2", "DELETE")).allow).toBe(false);
    expect((await rule("/api/projects/p2/submissions", "PUT")).allow).toBe(false);
    expect((await rule("/api/projects/p2/access")).allow).toBe(false);
  });

  it("everything else is closed: other projects do not exist, team pages and APIs are refused", async () => {
    expect(await rule("/api/projects/p3")).toEqual({ allow: false, status: 404 });
    expect(await rule("/voir/p3")).toEqual({ allow: false, status: 404, redirect: "/" });
    expect((await rule("/api/auth/asset-token", "GET", new URLSearchParams({ projectId: "p3" }))).allow).toBe(false);
    for (const p of ["/utilisateurs", "/telechargements"]) expect(await rule(p)).toEqual({ allow: false, status: 403, redirect: "/" });
    for (const p of ["/api/invites", "/api/libraries", "/api/ai/config", "/api/desktop/releases"]) expect((await rule(p)).allow).toBe(false);
    expect((await rule("/api/projects", "POST")).allow).toBe(false);
    expect((await rule("/api/projects")).allow).toBe(true);
    expect((await rule("/")).allow).toBe(true);
  });

  it("forgets deleted projects and accounts", async () => {
    await forgetProject("p1");
    expect(await sharedProjects(client.id)).toEqual({ p2: "editor" });
    await forgetUser(client.id);
    expect(await sharedProjects(client.id)).toEqual({});
  });
});
