"use client";
import { Wand2 } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export type CritiqueScope = { kind: "page"; pageName: string } | { kind: "site" };

export interface CritiqueIssue {
  priority: "haute" | "moyenne" | "basse";
  page: string;
  title: string;
  detail: string;
  fix: string;
}

/** Instructions of a design review. Sent as the user message; the server keeps Claude read-only. */
export function critiquePrompt(scope: CritiqueScope): string {
  const target =
    scope.kind === "page"
      ? `Portée : uniquement la page « ${scope.pageName} ».`
      : `Portée : tout le site (6 pages au plus, en commençant par l'accueil puis les pages les plus importantes).`;
  return [
    `Mode critique design. Tu es un directeur artistique exigeant et bienveillant. N'applique AUCUNE modification : tu observes et tu juges.`,
    target,
    `Pour chaque page de la portée : appelle view_page en desktop puis en mobile ; utilise read_page si la structure t'aide à comprendre.`,
    `Évalue : hiérarchie visuelle et lisibilité, typographie, couleurs et contrastes (accessibilité WCAG), espacements et alignements,`,
    `cohérence entre les pages et les composants, responsive mobile (débordements, tailles de texte, zones cliquables),`,
    `clarté des appels à l'action, contenu (textes génériques, images manquantes, titres SEO).`,
    `Réponds en français : un court bilan (2 à 4 phrases, ce qui fonctionne déjà inclus), puis termine OBLIGATOIREMENT par ce bloc :`,
    "```critique",
    `[{"priorite":"haute|moyenne|basse","page":"nom de la page","titre":"le problème en quelques mots","detail":"ce qui ne va pas et pourquoi","correction":"ce qu'il faut faire concrètement"}]`,
    "```",
    `Entre 3 et 12 problèmes, triés du plus important au moins important. Ne répète pas la liste hors du bloc.`,
  ].join("\n");
}

const BLOCK_RE = /```critique\s*([\s\S]*?)(```|$)/;
const PRIORITIES = ["haute", "moyenne", "basse"] as const;

/** Split an assistant reply into its prose and its critique issues (null while the block is incomplete). */
export function splitCritique(text: string): { prose: string; issues: CritiqueIssue[] | null; pending: boolean } {
  const m = BLOCK_RE.exec(text);
  if (!m) return { prose: text, issues: null, pending: false };
  const prose = (text.slice(0, m.index) + text.slice(m.index + m[0].length)).trim();
  if (!m[2]) return { prose, issues: null, pending: true };
  try {
    const raw = JSON.parse(m[1]!) as unknown;
    if (!Array.isArray(raw)) return { prose, issues: null, pending: false };
    const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const issues = raw.slice(0, 20).flatMap((r): CritiqueIssue[] => {
      if (!r || typeof r !== "object") return [];
      const o = r as Record<string, unknown>;
      const title = str(o.titre ?? o.title, 160);
      if (!title) return [];
      const p = str(o.priorite ?? o.priority, 20).toLowerCase();
      return [{
        priority: (PRIORITIES as readonly string[]).includes(p) ? (p as CritiqueIssue["priority"]) : "moyenne",
        page: str(o.page, 80),
        title,
        detail: str(o.detail, 800),
        fix: str(o.correction ?? o.fix, 800),
      }];
    });
    return { prose, issues, pending: false };
  } catch {
    return { prose, issues: null, pending: false };
  }
}

export function fixPrompt(issues: CritiqueIssue[]): string {
  const lines = issues.map((i, n) =>
    `${n + 1}. ${i.page ? `[${i.page}] ` : ""}${i.title}${i.detail ? ` — ${i.detail}` : ""}${i.fix ? `\n   Correction attendue : ${i.fix}` : ""}`,
  );
  return [
    issues.length > 1 ? `Corrige ces problèmes relevés par la critique design :` : `Corrige ce problème relevé par la critique design :`,
    ...lines,
    `Modifie uniquement ce qui est nécessaire, puis vérifie le rendu (desktop et mobile) avec view_page.`,
  ].join("\n");
}

const BADGE: Record<CritiqueIssue["priority"], string> = {
  haute: "bg-red-50 text-danger border-danger/20",
  moyenne: "bg-amber-50 text-warn border-warn/20",
  basse: "bg-panel-2 text-fg-2 border-line",
};

export function CritiqueCards({ issues, disabled, onFix }: { issues: CritiqueIssue[]; disabled: boolean; onFix: (issues: CritiqueIssue[]) => void }) {
  const important = issues.filter((i) => i.priority !== "basse");
  return (
    <div className="flex flex-col gap-1.5" data-testid="critique-issues">
      {issues.map((issue, i) => (
        <div key={i} className="rounded-lg border border-line bg-panel p-2.5" data-testid="critique-issue">
          <div className="flex items-start gap-1.5">
            <span className={cn("shrink-0 rounded border px-1 py-px text-[9px] font-semibold uppercase tracking-wide", BADGE[issue.priority])}>{issue.priority}</span>
            <p className="min-w-0 flex-1 text-xs font-semibold leading-snug">{issue.title}</p>
          </div>
          {issue.page && <p className="mt-0.5 text-[10px] text-muted">{issue.page}</p>}
          {issue.detail && <p className="mt-1 text-2xs leading-relaxed text-fg-2">{issue.detail}</p>}
          {issue.fix && <p className="mt-1 text-2xs leading-relaxed text-fg"><b className="font-medium">À faire :</b> {issue.fix}</p>}
          <Button size="sm" variant="subtle" className="mt-1.5 text-[10px]" disabled={disabled} onClick={() => onFix([issue])} data-testid="critique-fix">
            <Wand2 className="size-3" /> Corriger
          </Button>
        </div>
      ))}
      {issues.length > 1 && (
        <Button variant="primary" className="h-8 text-2xs" disabled={disabled} data-testid="critique-fix-all"
          onClick={() => onFix(important.length ? important : issues)}>
          <Wand2 className="size-3.5" /> Corriger {important.length ? `les ${important.length} points importants` : "tout"}
        </Button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ mini markdown */

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return <b key={i} className="font-semibold">{part.slice(2, -2)}</b>;
    if (/^`[^`]+`$/.test(part)) return <code key={i} className="rounded bg-panel-2 px-1 font-mono text-[10px]">{part.slice(1, -1)}</code>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** Headings, lists, bold and inline code. No HTML is interpreted. */
export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push(<p key={blocks.length} className="whitespace-pre-wrap">{inline(para.join("\n"))}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(
      <Tag key={blocks.length} className={cn("space-y-0.5 pl-4", list.ordered ? "list-decimal" : "list-disc")}>
        {list.items.map((it, i) => <li key={i}>{inline(it)}</li>)}
      </Tag>,
    );
    list = null;
  };
  for (const line of text.split("\n")) {
    const heading = /^#{1,4}\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (heading) {
      flushPara(); flushList();
      blocks.push(<p key={blocks.length} className="mt-1 text-xs font-semibold">{inline(heading[1]!)}</p>);
    } else if (bullet || ordered) {
      flushPara();
      const isOrdered = !bullet;
      if (list && list.ordered !== isOrdered) flushList();
      list ??= { ordered: isOrdered, items: [] };
      list.items.push((bullet ?? ordered)![1]!);
    } else if (!line.trim()) {
      flushPara(); flushList();
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara(); flushList();
  return <div className="flex flex-col gap-1.5 text-xs leading-relaxed text-fg">{blocks}</div>;
}
