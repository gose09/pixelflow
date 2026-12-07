import "server-only";
import { FileProjectRepository, type ProjectRepository } from "@studioflow/storage";

const g = globalThis as unknown as { __sfRepo?: ProjectRepository };

/** Single repository instance per server process. */
export function repo(): ProjectRepository {
  g.__sfRepo ??= new FileProjectRepository();
  return g.__sfRepo;
}
