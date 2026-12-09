import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  MAX_FIELDS, addSubmission, allowSubmission, cleanFields, deleteSubmissions, formName, listSubmissions, readFormsConfig, submissionsCsv,
  validWebhook, writeFormsConfig,
} from "./forms";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "sf-forms-"));
  process.env.STUDIOFLOW_DATA_DIR = dir;
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("form answers", () => {
  it("keeps text fields, drops meta fields, catches the honeypot", () => {
    expect(cleanFields([["name", "Léa"], ["_next", "x"], ["file", {}], ["tags", "a"], ["tags", "b"]])).toEqual({ fields: { name: "Léa", tags: "a, b" }, spam: false });
    expect(cleanFields([["email", "x@y.z"], ["_gotcha", "bot"]]).spam).toBe(true);
    const many = Array.from({ length: 80 }, (_, i) => [`f${i}`, "v"] as [string, string]);
    expect(Object.keys(cleanFields(many).fields)).toHaveLength(MAX_FIELDS);
    expect(cleanFields([["msg", "x".repeat(9000)]]).fields.msg).toHaveLength(5000);
    expect(formName("contact")).toBe("contact");
    expect(formName("../x")).toBe("formulaire");
  });

  it("stores, lists and deletes answers per project", async () => {
    const a = await addSubmission("p1", { form: "contact", fields: { name: "A" } });
    await addSubmission("p1", { form: "contact", fields: { name: "B" } });
    expect((await listSubmissions("p1")).map((s) => s.fields.name)).toEqual(["A", "B"]);
    expect(await listSubmissions("p2")).toEqual([]);
    expect(await deleteSubmissions("p1", [a.id])).toBe(1);
    expect((await listSubmissions("p1")).map((s) => s.fields.name)).toEqual(["B"]);
    expect(await deleteSubmissions("p1")).toBe(1);
    expect(await listSubmissions("p1")).toEqual([]);
    await expect(addSubmission("../etc", { form: "x", fields: {} })).rejects.toThrow();
  });

  it("webhook config", async () => {
    expect(validWebhook("https://hooks.example.com/x")).toBe(true);
    expect(validWebhook("javascript:alert(1)")).toBe(false);
    expect(validWebhook("https://user:pw@example.com")).toBe(false);
    await writeFormsConfig("p1", { webhook: "https://hooks.example.com/x" });
    expect(await readFormsConfig("p1")).toEqual({ webhook: "https://hooks.example.com/x" });
  });

  it("rate-limits each sender", () => {
    const t = 1_000_000;
    for (let i = 0; i < 20; i++) expect(allowSubmission("ip|p", t + i)).toBe(true);
    expect(allowSubmission("ip|p", t + 30)).toBe(false);
    expect(allowSubmission("other|p", t + 30)).toBe(true);
    expect(allowSubmission("ip|p", t + 11 * 60_000)).toBe(true);
  });

  it("CSV export is spreadsheet-safe", () => {
    const csv = submissionsCsv([{ id: "s", at: "2026-01-01", form: "contact", fields: { name: "=HYPERLINK(1)", msg: 'a;"b"' } }]);
    expect(csv.startsWith("﻿Date;Formulaire;Page;name;msg")).toBe(true);
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toContain('"a;""b"""');
  });
});
