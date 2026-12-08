"use client";
import { Loader2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <main className="sf-dots flex min-h-screen items-center justify-center bg-bg p-6">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-7 shadow-xl">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-accent text-base font-bold text-white">S</span>
          <span className="text-sm font-semibold">StudioFlow</span>
        </div>
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="mt-1 text-xs leading-relaxed text-fg-2">{subtitle}</p>
        <div className="mt-5">{children}</div>
      </div>
    </main>
  );
}

export function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-2xs font-medium text-fg-2">{label}</span>
      <TextInput {...props} className="h-9 text-sm" />
    </label>
  );
}

/** Submits JSON to `url`; on success redirects to `next`. */
export function useSubmit(url: string, next: () => string) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (body: unknown) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.issues?.[0] ?? data.error ?? `Erreur ${res.status}`);
      window.location.assign(next());
    } catch {
      setError("Serveur injoignable");
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, submit };
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <Button type="submit" variant="primary" disabled={busy} className="mt-1 h-9 w-full text-sm" data-testid="auth-submit">
      {busy && <Loader2 className="size-4 animate-spin" />} {children}
    </Button>
  );
}
