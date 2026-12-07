"use client";
import * as Tooltip from "@radix-ui/react-tooltip";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "ghost" | "subtle" | "primary" | "danger" | "outline";
const variants: Record<Variant, string> = {
  ghost: "text-fg-2 hover:bg-panel-3 hover:text-fg",
  subtle: "bg-panel-3 text-fg hover:bg-line-strong",
  primary: "bg-accent text-white hover:bg-accent-2 shadow-[0_0_0_1px_rgb(255_255_255/0.08)_inset]",
  danger: "bg-danger/15 text-danger hover:bg-danger/25",
  outline: "border border-line-strong text-fg-2 hover:text-fg hover:border-muted",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "sm" | "md" | "icon" | "icon-sm";
  active?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "ghost", size = "md", active, type = "button", ...props }, ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex select-none items-center justify-center gap-1.5 rounded-md font-medium transition-colors outline-none",
        "focus-visible:ring-2 focus-visible:ring-accent/60 disabled:pointer-events-none disabled:opacity-40",
        size === "sm" && "h-6 px-2 text-2xs",
        size === "md" && "h-7 px-2.5 text-xs",
        size === "icon" && "size-7",
        size === "icon-sm" && "size-6",
        variants[variant],
        active && "bg-accent-soft text-accent-2 hover:bg-accent-soft hover:text-accent-2",
        className,
      )}
      {...props}
    />
  );
});

/** Icon button with an accessible label and a tooltip (label + optional shortcut). */
export const IconButton = forwardRef<HTMLButtonElement, ButtonProps & { label: string; shortcut?: string; side?: "top" | "bottom" | "left" | "right" }>(
  function IconButton({ label, shortcut, side = "bottom", size = "icon", ...props }, ref) {
    return (
      <Tip label={label} shortcut={shortcut} side={side}>
        <Button ref={ref} size={size} aria-label={label} {...props} />
      </Tip>
    );
  },
);

export function Tip({ label, shortcut, side = "bottom", children }: { label: string; shortcut?: string; side?: "top" | "bottom" | "left" | "right"; children: ReactNode }) {
  return (
    <Tooltip.Root delayDuration={350}>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side={side} sideOffset={6} className="sf-pop z-50 flex items-center gap-2 rounded-md border border-line bg-panel-3 px-2 py-1 text-2xs text-fg shadow-xl">
          {label}
          {shortcut && <kbd className="font-mono text-muted">{shortcut}</kbd>}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
