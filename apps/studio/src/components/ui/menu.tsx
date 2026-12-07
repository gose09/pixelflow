"use client";
import * as M from "@radix-ui/react-dropdown-menu";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export const Menu = M.Root;
export const MenuTrigger = M.Trigger;

export function MenuContent({ children, align = "start" }: { children: ReactNode; align?: "start" | "end" | "center" }) {
  return (
    <M.Portal>
      <M.Content align={align} sideOffset={4} className="sf-pop z-50 min-w-44 rounded-lg border border-line bg-panel-2 p-1 shadow-2xl">
        {children}
      </M.Content>
    </M.Portal>
  );
}

export function MenuItem({ children, onSelect, danger, shortcut, disabled }: { children: ReactNode; onSelect: () => void; danger?: boolean; shortcut?: string; disabled?: boolean }) {
  return (
    <M.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cn(
        "flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-xs outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-accent-soft",
        danger ? "text-danger" : "text-fg-2 data-[highlighted]:text-fg",
      )}
    >
      {children}
      {shortcut && <span className="ml-auto pl-4 font-mono text-2xs text-muted">{shortcut}</span>}
    </M.Item>
  );
}

export const MenuSeparator = () => <M.Separator className="my-1 h-px bg-line" />;
