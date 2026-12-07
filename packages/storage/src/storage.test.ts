import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createProject } from "@studioflow/core";
import { ConflictError, FileProjectRepository, NotFoundError } from "./index";
import { UploadError, isSafeSvg, validateUpload } from "./uploads";

let dir: string;
let repo: FileProjectRepository;
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "sf-"));
  repo = new FileProjectRepository(dir);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("FileProjectRepository", () => {
  it("creates, lists, saves with optimistic concurrency and versions", async () => {
    const p = await repo.create(createProject("Alpha"));
    expect((await repo.list()).map((s) => s.name)).toEqual(["Alpha"]);
    const saved = await repo.save({ ...p, name: "Beta" }, { expectedUpdatedAt: p.updatedAt });
    expect((await repo.get(p.id))?.name).toBe("Beta");
    await expect(repo.save({ ...p, name: "Gamma" }, { expectedUpdatedAt: p.updatedAt })).rejects.toBeInstanceOf(ConflictError);
    const v = await repo.createVersion(p.id, "Before redesign");
    await repo.save({ ...saved, name: "Delta" });
    expect((await repo.getVersion(p.id, v.id))?.name).toBe("Beta");
    expect(await repo.listVersions(p.id)).toHaveLength(1);
    await repo.delete(p.id);
    expect(await repo.get(p.id)).toBeNull();
  });

  it("rejects path traversal and invalid documents", async () => {
    await expect(repo.get("../etc")).rejects.toBeInstanceOf(NotFoundError);
    const p = await repo.create(createProject("A"));
    await expect(repo.readAsset(p.id, "../project.json")).rejects.toBeInstanceOf(NotFoundError);
    await expect(repo.save({ ...p, pages: [] })).rejects.toThrow();
  });

  it("stores assets", async () => {
    const p = await repo.create(createProject("A"));
    await repo.putAsset(p.id, "logo.png", new Uint8Array([1, 2]));
    expect(await repo.readAsset(p.id, "logo.png")).toEqual(new Uint8Array([1, 2]));
    await repo.deleteAsset(p.id, "logo.png");
    expect(await repo.readAsset(p.id, "logo.png")).toBeNull();
  });
});

describe("upload validation", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  it("accepts matching signatures", () => {
    expect(validateUpload("Mon Logo.PNG", "image/png", png)).toMatchObject({ kind: "image", ext: "png", safeBaseName: "mon-logo" });
  });
  it("rejects spoofed content and dangerous svg", () => {
    expect(() => validateUpload("x.png", "image/png", new TextEncoder().encode("<svg>"))).toThrow(UploadError);
    expect(() => validateUpload("x.exe", "application/octet-stream", png)).toThrow(UploadError);
    expect(isSafeSvg(`<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>`)).toBe(true);
    expect(isSafeSvg(`<svg><script>alert(1)</script></svg>`)).toBe(false);
    expect(isSafeSvg(`<svg onload="alert(1)"></svg>`)).toBe(false);
    expect(isSafeSvg(`<svg><image href="https://evil/x.png"/></svg>`)).toBe(false);
  });
});
