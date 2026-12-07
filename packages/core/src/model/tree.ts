import type { Page, SFNode } from "./schema";

export type NodeMap = Record<string, SFNode>;

export function getNode(page: Pick<Page, "nodes">, id: string): SFNode {
  const n = page.nodes[id];
  if (!n) throw new Error(`Node not found: ${id}`);
  return n;
}

/** Map child id -> parent id. */
export function buildParentMap(nodes: NodeMap): Map<string, string> {
  const map = new Map<string, string>();
  for (const n of Object.values(nodes)) for (const c of n.children) map.set(c, n.id);
  return map;
}

export function findParentId(nodes: NodeMap, id: string): string | undefined {
  for (const n of Object.values(nodes)) if (n.children.includes(id)) return n.id;
  return undefined;
}

/** Depth-first pre-order list of ids in the subtree rooted at `rootId` (inclusive). */
export function collectSubtree(nodes: NodeMap, rootId: string): string[] {
  const out: string[] = [];
  const walk = (id: string) => {
    const n = nodes[id];
    if (!n) return;
    out.push(id);
    n.children.forEach(walk);
  };
  walk(rootId);
  return out;
}

export function isAncestor(nodes: NodeMap, ancestorId: string, id: string): boolean {
  return collectSubtree(nodes, ancestorId).includes(id);
}

/** Path of ids from root to `id` (inclusive), or [] if unreachable. */
export function pathTo(nodes: NodeMap, rootId: string, id: string): string[] {
  const parents = buildParentMap(nodes);
  const path: string[] = [];
  let cur: string | undefined = id;
  while (cur) {
    path.unshift(cur);
    if (cur === rootId) return path;
    cur = parents.get(cur);
  }
  return [];
}

/** Can this node type contain children? */
export function acceptsChildren(node: SFNode): boolean {
  if (node.type === "container" || node.type === "form") return true;
  // Links and buttons hold either a text label or child elements (e.g. text + icon).
  return (node.type === "link" || node.type === "button") && node.props.text === undefined;
}

export interface IntegrityIssue {
  nodeId?: string;
  message: string;
}

/** Structural checks the Zod schema cannot express: reachability, single parent, no cycles. */
export function checkTreeIntegrity(nodes: NodeMap, rootId: string): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  if (!nodes[rootId]) return [{ message: `racine ${rootId} manquante` }];
  const seen = new Set<string>();
  const walk = (id: string, stack: Set<string>) => {
    if (stack.has(id)) {
      issues.push({ nodeId: id, message: "cycle détecté" });
      return;
    }
    if (seen.has(id)) {
      issues.push({ nodeId: id, message: "élément avec plusieurs parents" });
      return;
    }
    const n = nodes[id];
    if (!n) {
      issues.push({ nodeId: id, message: "référence d'enfant inexistante" });
      return;
    }
    if (n.id !== id) issues.push({ nodeId: id, message: "l'id de l'élément ne correspond pas à sa clé" });
    seen.add(id);
    stack.add(id);
    n.children.forEach((c) => walk(c, stack));
    stack.delete(id);
  };
  walk(rootId, new Set());
  for (const id of Object.keys(nodes)) if (!seen.has(id)) issues.push({ nodeId: id, message: "élément orphelin" });
  return issues;
}
