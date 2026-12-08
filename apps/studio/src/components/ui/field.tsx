"use client";
import { forwardRef, useEffect, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export const inputClass =
  "h-7 w-full min-w-0 rounded-md border border-line bg-panel px-2 text-2xs text-fg placeholder:text-muted/70 outline-none transition-colors hover:border-line-strong focus:border-accent focus:ring-2 focus:ring-accent/15";

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function TextInput({ className, ...p }, ref) {
  return <input ref={ref} className={cn(inputClass, className)} spellCheck={false} {...p} />;
});

/**
 * Input that edits locally and commits on Enter/blur. Escape reverts.
 * `placeholder` shows the inherited value when nothing is set at this level.
 */
export function CommitInput({
  value, onCommit, placeholder, className, prefix, ariaLabel, suffix, validate, list, normalize,
}: {
  list?: string;
  normalize?: (v: string) => string;
  value: string | undefined;
  onCommit: (v: string | undefined) => void;
  placeholder?: string;
  className?: string;
  prefix?: ReactNode;
  suffix?: ReactNode;
  ariaLabel?: string;
  validate?: (v: string) => string | undefined;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [error, setError] = useState<string>();
  useEffect(() => setDraft(value ?? ""), [value]);
  const commit = () => {
    const raw = draft.trim();
    const v = raw && normalize ? normalize(raw) : raw;
    if (v !== raw) setDraft(v);
    if (v === (value ?? "")) return;
    const err = v && validate ? validate(v) : undefined;
    setError(err);
    if (err) return;
    onCommit(v === "" ? undefined : v);
  };
  return (
    <label className={cn("relative flex min-w-0 items-center", className)} title={error}>
      {prefix && <span className="pointer-events-none absolute left-1.5 text-2xs text-muted">{prefix}</span>}
      <input
        aria-label={ariaLabel}
        list={list}
        className={cn(inputClass, prefix ? "pl-5" : undefined, suffix ? "pr-6" : undefined, error && "border-danger")}
        value={draft}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") {
            setDraft(value ?? "");
            setError(undefined);
            (e.target as HTMLInputElement).blur();
          }
          e.stopPropagation();
        }}
      />
      {suffix && <span className="absolute right-1 flex items-center">{suffix}</span>}
    </label>
  );
}

export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(inputClass, "cursor-pointer appearance-none bg-[length:10px] bg-[right_6px_center] bg-no-repeat pr-5", className)}
      style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%237d8391' fill='none' stroke-width='1.5'/%3E%3C/svg%3E")` }}
      {...p}
    >
      {children}
    </select>
  );
}

export function Segmented<T extends string>({
  value, options, onChange, className,
}: {
  value: T | undefined;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex h-7 rounded-md bg-panel-3 p-0.5", className)} role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          aria-label={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex flex-1 items-center justify-center rounded-[5px] text-2xs text-muted transition-colors hover:text-fg",
            value === o.value && "bg-panel text-accent shadow-sm",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Row({ label, children, indicator, onReset }: { label: string; children: ReactNode; indicator?: "set" | "inherited" | null; onReset?: () => void }) {
  return (
    <div className="grid grid-cols-[72px_1fr] items-center gap-2">
      <span className="flex items-center gap-1 truncate text-2xs text-muted">
        {indicator === "set" ? (
          <button type="button" title="Réinitialiser" onClick={onReset} className="size-1.5 shrink-0 rounded-full bg-accent hover:ring-2 hover:ring-accent/40" />
        ) : indicator === "inherited" ? (
          <span title="Hérité d'une taille d'écran plus grande" className="size-1.5 shrink-0 rounded-full border border-warn" />
        ) : null}
        {label}
      </span>
      <div className="flex min-w-0 items-center gap-1">{children}</div>
    </div>
  );
}
