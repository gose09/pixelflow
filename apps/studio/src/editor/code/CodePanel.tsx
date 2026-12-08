"use client";
import { javascript } from "@codemirror/lang-javascript";
import { lintGutter, setDiagnostics, type Diagnostic as CMDiagnostic } from "@codemirror/lint";
import { EditorView } from "@codemirror/view";
import { generatePageCode } from "@studioflow/core";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { AlertTriangle, Check, Copy, FileCode2, Info, RotateCcw, XCircle } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { currentPage, useEditor } from "../store";

const editorTheme = EditorView.theme(
  {
    "&": { backgroundColor: "var(--color-panel)", color: "#1f2328" },
    ".cm-gutters": { backgroundColor: "var(--color-panel-2)", borderRight: "1px solid var(--color-line)", color: "#9aa0ab" },
    ".cm-activeLine": { backgroundColor: "#2563eb08" },
    ".cm-activeLineGutter": { backgroundColor: "#2563eb10" },
    ".cm-cursor": { borderLeftColor: "var(--color-accent)" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": { backgroundColor: "#2563eb26 !important" },
  },
  { dark: false },
);

export function CodePanel() {
  const page = useEditor((s) => currentPage(s));
  const project = useEditor((s) => s.project);
  const code = useEditor((s) => s.code);
  const focused = useEditor((s) => s.codeFocused);
  const ref = useRef<ReactCodeMirrorRef>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const generated = useMemo(() => (project && page ? generatePageCode(project, page) : ""), [project, page]);
  const draft = code && page && code.pageId === page.id ? code : null;
  // While typing (or while the code has a syntax error) the user's text wins; otherwise show the model.
  const value = draft && (focused || draft.status === "syntax-error") ? draft.text : generated;

  const extensions = useMemo(() => [javascript({ jsx: true, typescript: true }), lintGutter(), editorTheme, EditorView.lineWrapping], []);

  // Push parser diagnostics into CodeMirror.
  useEffect(() => {
    const view = ref.current?.view;
    if (!view) return;
    const doc = view.state.doc;
    const diags: CMDiagnostic[] = (draft?.diagnostics ?? []).filter((d) => d.severity !== "info").map((d) => {
      const line = doc.line(Math.min(Math.max(1, d.line), doc.lines));
      const from = Math.min(line.from + Math.max(0, d.column - 1), line.to);
      return { from, to: Math.max(from, line.to), severity: d.severity === "error" ? "error" : "warning", message: d.message };
    });
    view.dispatch(setDiagnostics(view.state, diags));
  }, [draft?.diagnostics, value]);

  if (!page || !project) return null;
  const onChange = (text: string) => {
    useEditor.getState().setCodeText(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => useEditor.getState().applyCode(text), 400);
  };

  const status = page.codeOverride ? "preserved" : draft?.status ?? "idle";
  const infos = (draft?.diagnostics ?? []).filter((d) => d.severity !== "error");
  const error = draft?.diagnostics.find((d) => d.severity === "error");

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel" data-testid="code-panel">
      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-line px-3 text-2xs">
        <FileCode2 className="size-3.5 text-accent-2" />
        <span className="font-mono text-fg-2">app{page.path === "/" ? "" : page.path}/page.tsx</span>
        <span className="text-muted">· React + Tailwind</span>
        <div className="ml-auto flex items-center gap-1">
          {page.codeOverride && (
            <Button size="sm" variant="outline" onClick={() => {
              useEditor.getState().commit("Discard custom code", (_p, pg) => { delete pg.codeOverride; });
              useEditor.getState().set("code", null);
            }}>
              <RotateCcw className="size-3" /> Revenir au code généré
            </Button>
          )}
          <Button size="sm" onClick={() => { void navigator.clipboard.writeText(value); useEditor.getState().notify("Code copié", "ok"); }}>
            <Copy className="size-3" /> Copier
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        <CodeMirror
          ref={ref}
          value={value}
          height="100%"
          theme="light"
          extensions={extensions}
          onChange={onChange}
          onFocus={() => useEditor.getState().set("codeFocused", true)}
          onBlur={() => {
            const s = useEditor.getState();
            s.set("codeFocused", false);
            clearTimeout(timer.current);
            const d = s.code;
            if (d && d.pageId === s.pageId && d.status !== "syntax-error") {
              s.applyCode(d.text);
              // Re-format from the model on blur (the canonical code).
              if (useEditor.getState().code?.status === "applied") s.set("code", null);
            }
          }}
          basicSetup={{ foldGutter: true, highlightActiveLine: true, autocompletion: true, bracketMatching: true }}
          aria-label="Code source de la page"
        />
      </div>
      <div className="flex h-7 shrink-0 items-center gap-2 border-t border-line px-3 text-2xs" role="status">
        {status === "syntax-error" && error ? (
          <span className="flex min-w-0 items-center gap-1.5 text-danger"><XCircle className="size-3 shrink-0" /><span className="truncate">Ligne {error.line}:{error.column} — {error.message}</span></span>
        ) : status === "preserved" ? (
          <span className="flex min-w-0 items-center gap-1.5 text-warn" title={page.codeOverride?.reason}><AlertTriangle className="size-3 shrink-0" /><span className="truncate">Hors périmètre visuel — code conservé : {page.codeOverride?.reason}</span></span>
        ) : (
          <span className="flex items-center gap-1.5 text-ok"><Check className="size-3" />{status === "applied" ? "Appliqué au design" : "Synchronisé avec le design"}</span>
        )}
        {infos.length > 0 && status !== "syntax-error" && (
          <span className="ml-auto flex items-center gap-1 text-muted" title={infos.map((d) => d.message).join("\n")}>
            <Info className="size-3" /> {infos.length} classe{infos.length > 1 ? "s" : ""} conservée{infos.length > 1 ? "s" : ""}
          </span>
        )}
      </div>
    </div>
  );
}
