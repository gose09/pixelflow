import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { connect } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  MANIFEST, PublishError, cleanRemoteDir, loadPublish, publicConfig, publishSftp, saveSftpConfig, siteFiles, syncSite, testSftp, type RemoteFs,
} from "./publish";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "sf-publish-"));
  process.env.STUDIOFLOW_DATA_DIR = dir;
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

function fakeFs(initial: Record<string, string> = {}) {
  const files = new Map<string, Buffer>(Object.entries(initial).map(([k, v]) => [k, Buffer.from(v)]));
  const dirs: string[] = [];
  const fs: RemoteFs = {
    mkdir: async (d) => { dirs.push(d); },
    put: async (f, data) => { files.set(f, data); },
    remove: async (f) => { if (!files.delete(f)) throw new Error("ENOENT"); },
    read: async (f) => files.get(f) ?? null,
  };
  return { fs, files, dirs };
}

describe("publishing", () => {
  it("only the site is sent, never source files", () => {
    const out = siteFiles({ "index.html": "<h1>", "styles/site.css": "a{}", "README.md": "x", "design/design.json": "{}", "assets/a.png": new Uint8Array([1]) });
    expect(Object.keys(out).sort()).toEqual(["assets/a.png", "index.html", "styles/site.css"]);
    expect(() => siteFiles({ "../x.html": "" })).toThrow(PublishError);
  });

  it("remote folder: relative or absolute, never ..", () => {
    expect(cleanRemoteDir(" www/ ")).toBe("www");
    expect(cleanRemoteDir("/home/me/public_html")).toBe("/home/me/public_html");
    expect(cleanRemoteDir("")).toBe(".");
    expect(() => cleanRemoteDir("www/../../etc")).toThrow();
  });

  it("uploads, then removes only what StudioFlow wrote before", async () => {
    const { fs, files } = fakeFs({ "www/client-file.php": "<?php", "www/old.html": "old" });
    const first = await syncSite(fs, "www", { "index.html": Buffer.from("1"), "old.html": Buffer.from("2"), "styles/a.css": Buffer.from("3") });
    expect(first).toEqual({ uploaded: 3, removed: 0 });
    expect(JSON.parse(files.get(`www/${MANIFEST}`)!.toString()).files).toEqual(["index.html", "old.html", "styles/a.css"]);
    const second = await syncSite(fs, "www", { "index.html": Buffer.from("1b") });
    expect(second).toEqual({ uploaded: 1, removed: 2 });
    expect([...files.keys()].sort()).toEqual([`www/${MANIFEST}`, "www/client-file.php", "www/index.html"]);
  });

  it("a forged manifest cannot delete outside the folder", async () => {
    const { fs, files } = fakeFs({ "www/.studioflow.json": JSON.stringify({ files: ["../secret", "/etc/passwd", "ok.html"] }), secret: "s", "www/ok.html": "x" });
    const r = await syncSite(fs, "www", { "index.html": Buffer.from("1") });
    expect(r.removed).toBe(1);
    expect(files.has("secret")).toBe(true);
  });

  it("settings keep secrets on the server and drop the host key when the host changes", async () => {
    await expect(saveSftpConfig("p1", { host: "example.com", port: 22, username: "u", remoteDir: "www" })).rejects.toThrow(/mot de passe/);
    await expect(saveSftpConfig("p1", { host: "bad host;rm", port: 22, username: "u", remoteDir: "www", password: "x" })).rejects.toThrow(/serveur invalide/);
    await saveSftpConfig("p1", { host: "example.com", port: 22, username: "u", remoteDir: "www", password: "pw" });
    const kept = await saveSftpConfig("p1", { host: "example.com", port: 22, username: "u2", remoteDir: "www" });
    expect(kept.password).toBe("pw");
    expect(publicConfig(kept)).toEqual({ host: "example.com", port: 22, username: "u2", remoteDir: "www", hasPassword: true, hasKey: false });
    expect(JSON.stringify(publicConfig(kept))).not.toContain("pw");
    expect((await stat(path.join(dir, "publish", "p1.json"))).mode & 0o077).toBe(0);
    await expect(publishSftp("p1", {}, "x")).rejects.toThrow(/Testez d’abord/);
  });
});

/** Real SFTP round trip when a test server runs (see docs: STUDIOFLOW_TEST_SFTP=host:port:user:password:homedir). */
const target = process.env.STUDIOFLOW_TEST_SFTP?.split(":");
const reachable = target
  ? await new Promise<boolean>((resolve) => {
      const s = connect(Number(target[1]), target[0]!, () => { s.end(); resolve(true); });
      s.on("error", () => resolve(false));
    })
  : false;

describe.skipIf(!reachable)("publishing over real SFTP", () => {
  it("test pins the host key, publish uploads and cleans up, a changed key is refused", async () => {
    const [host, port, username, password, home] = target!;
    await saveSftpConfig("real", { host: host!, port: Number(port), username: username!, password, remoteDir: "www-test" });
    const t = await testSftp("real");
    expect(t.fingerprint).toMatch(/^SHA256:/);
    expect(t.pinned).toBe(true);
    expect((await testSftp("real")).pinned).toBe(false);

    const r1 = await publishSftp("real", { "index.html": "<h1>Bonjour</h1>", "styles/site.css": "h1{}", "README.md": "no" }, "Test");
    expect(r1).toMatchObject({ ok: true, uploaded: 2 });
    expect(await readFile(path.join(home!, "www-test", "index.html"), "utf8")).toBe("<h1>Bonjour</h1>");
    const r2 = await publishSftp("real", { "index.html": "<h1>v2</h1>" }, "Test");
    expect(r2).toMatchObject({ ok: true, uploaded: 1, removed: 1 });
    expect((await readdir(path.join(home!, "www-test"))).sort()).toEqual([MANIFEST, "index.html", "styles"]);
    expect((await loadPublish("real")).last?.ok).toBe(true);

    // Someone swapped the server: the pinned key no longer matches.
    const data = await loadPublish("real");
    await import("node:fs/promises").then((m) => m.writeFile(path.join(dir, "publish", "real.json"), JSON.stringify({ ...data, sftp: { ...data.sftp, hostKey: "AAAA" } })));
    await expect(publishSftp("real", { "index.html": "x" }, "Test")).rejects.toMatchObject({ code: "hostkey-changed" });

    await saveSftpConfig("real", { host: host!, port: Number(port), username: username!, password: "faux", remoteDir: "www-test" });
    await expect(testSftp("real", true)).rejects.toThrow(/refusés/);
  }, 30_000);
});
