import {
  componentAssetFiles, componentDependencies, componentHash, deepClone, newId, renameComponentAssets, zId, type Asset, type CustomComponent,
  type LibraryImport,
} from "@studioflow/core";
import { NotFoundError } from "@studioflow/storage";
import { z } from "zod";
import { HttpError, handle, json, readJsonBody } from "@/lib/server/http";
import { repo } from "@/lib/server/repo";

type Ctx = { params: Promise<{ id: string }> };

const zImport = z.object({ libraryId: zId, componentIds: z.array(zId).min(1).max(100) });

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.byteLength === b.byteLength && a.every((v, i) => v === b[i]);

/**
 * Copy library components into project `id`: returns them (asset references
 * adapted) with the colors, fonts and animations they use, and copies their
 * images into the project. The editor applies the result (single writer).
 */
export async function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    const body = zImport.parse(await readJsonBody(req, 16_000));
    if (body.libraryId === id) throw new HttpError(400, "Un projet ne peut pas être sa propre bibliothèque");
    const [target, library] = await Promise.all([repo().get(id), repo().get(body.libraryId)]);
    if (!target) throw new NotFoundError("Projet introuvable");
    if (!library?.settings.library) throw new NotFoundError("Bibliothèque introuvable");

    const components: CustomComponent[] = [];
    const result: LibraryImport & { assets: Asset[] } = { libraryId: library.id, components, tokens: { colors: {}, fonts: {} }, animations: [], assets: [] };
    const taken = new Set(target.assets.map((a) => a.fileName));
    const renames = new Map<string, string>();

    for (const componentId of body.componentIds) {
      const original = library.components.find((c) => c.id === componentId);
      if (!original) throw new NotFoundError("Composant introuvable dans la bibliothèque");
      const c = deepClone(original);
      c.source = { projectId: library.id, componentId: original.id, hash: componentHash(original) };

      for (const file of componentAssetFiles(c)) {
        if (renames.has(file)) continue;
        const meta = library.assets.find((a) => a.fileName === file);
        const bytes = meta && (await repo().readAsset(library.id, file));
        if (!meta || !bytes) continue; // built-in or missing asset: reference kept as is
        const existing = taken.has(file) ? await repo().readAsset(id, file) : null;
        if (existing && sameBytes(existing, bytes)) {
          renames.set(file, file);
          continue;
        }
        let name = file;
        const dot = file.lastIndexOf(".");
        while (taken.has(name)) name = `${file.slice(0, dot)}-${newId().slice(0, 4).toLowerCase()}${file.slice(dot)}`;
        await repo().putAsset(id, name, bytes);
        taken.add(name);
        renames.set(file, name);
        result.assets.push({ ...meta, id: newId("as_"), fileName: name, folder: "Bibliotheques", createdAt: new Date().toISOString() });
      }
      renameComponentAssets(c, new Map([...renames].filter(([a, b]) => a !== b)));

      const deps = componentDependencies(library, original);
      Object.assign(result.tokens.colors, deps.tokens.colors);
      Object.assign(result.tokens.fonts, deps.tokens.fonts);
      for (const a of deps.animations) if (!result.animations.some((x) => x.name === a.name)) result.animations.push(a);
      components.push(c);
    }
    return json(result);
  });
}
