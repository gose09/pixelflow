"use client";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Eye, Share2 } from "lucide-react";
import { useState } from "react";
import { ShareDialog } from "@/components/auth/ShareDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-client";
import { useEditor } from "./store";

/** "Live view" (what clients see, updated on every save) and "Share" (team only). */
export function LiveButtons() {
  const project = useEditor((s) => s.project);
  const isClient = useAuth((s) => s.status?.user?.role === "client");
  const [share, setShare] = useState(false);
  if (!project) return null;
  return (
    <>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <a href={`/voir/${project.id}`} target="_blank" rel="noopener" aria-label="Vue client en direct" data-testid="open-live"
            className="flex h-7 w-8 items-center justify-center rounded-md text-muted hover:bg-panel-3 hover:text-fg">
            <Eye className="size-4" />
          </a>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content sideOffset={6} className="z-50 rounded-md bg-navy px-2 py-1 text-2xs text-white">Vue client en direct</Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
      {!isClient && (
        <Button size="sm" variant="outline" onClick={() => setShare(true)} data-testid="share-open"><Share2 className="size-3" /> Partager</Button>
      )}
      {share && <ShareDialog project={project} open onOpenChange={setShare} />}
    </>
  );
}
