/** Roles, shared by the server and the browser (no Node.js imports here). */
export const ROLES = ["admin", "editor", "client"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = { admin: "Administrateur", editor: "Éditeur", client: "Client" };
export const ROLE_HINTS: Record<Role, string> = {
  admin: "Tous les projets, gère les comptes",
  editor: "Tous les projets",
  client: "Seulement les projets partagés avec lui",
};

/** Access to one project given to a client account. */
export const PROJECT_ROLES = ["viewer", "editor"] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];
export const PROJECT_ROLE_LABELS: Record<ProjectRole, string> = { viewer: "Voit le site en direct", editor: "Peut modifier" };

/** What the signed-in person may do with a project: everything, edit its content, or only watch it. */
export type ProjectAccess = "owner" | ProjectRole;
