"use client";
import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Dialog({
  open, onOpenChange, title, description, children, className,
}: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-[#0e1730]/40 backdrop-blur-[2px]" />
        <D.Content
          className={cn("sf-pop fixed left-1/2 top-1/2 z-50 w-[min(560px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line bg-panel p-0 shadow-2xl outline-none", className)}
        >
          <div className="flex items-start justify-between border-b border-line px-4 py-3">
            <div>
              <D.Title className="text-sm font-semibold">{title}</D.Title>
              {description ? <D.Description className="mt-0.5 text-2xs text-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
            </div>
            <D.Close className="rounded-md p-1 text-muted hover:bg-panel-3 hover:text-fg" aria-label="Fermer">
              <X className="size-4" />
            </D.Close>
          </div>
          <div className="max-h-[70vh] overflow-auto p-4">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
