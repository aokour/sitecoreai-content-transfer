"use client";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useShowTemplateNames } from "@/hooks/use-show-template-names";
import { cn } from "@/lib/utils";
import { useId } from "react";

/**
 * View option for the item trees: show each item's template name next to its
 * name (each pane shows its own environment's template). On by default: it
 * tells items apart when several templates share an icon, or when an item was
 * re-templated between environments. Turning it off gives the rows more room.
 * The choice is remembered per browser and applies to every tree.
 */
export function TemplateNamesToggle({ className }: { className?: string }) {
  const [show, setShow] = useShowTemplateNames();
  const id = useId();
  const labelId = `${id}-label`;

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Switch
        id={id}
        checked={show}
        onCheckedChange={setShow}
        // The Switch falls back to a generic aria-label unless it's labelled
        // explicitly, and aria-label would override <Label htmlFor>.
        aria-labelledby={labelId}
      />
      <Label
        id={labelId}
        htmlFor={id}
        className="cursor-pointer text-xs font-normal text-muted-foreground"
      >
        Show template names
      </Label>
    </div>
  );
}
