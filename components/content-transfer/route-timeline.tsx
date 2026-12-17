"use client";

import { Timeline } from "@/components/ui/timeline";
import { cn } from "@/lib/utils";
import { ArrowDown } from "lucide-react";

interface RouteTimelineProps {
  fromLabel?: string;
  fromName: string;
  toLabel?: string;
  toName: string;
  /** "sm" for the wizard sidebar, "md" for dialogs. */
  size?: "sm" | "md";
  className?: string;
}

/**
 * Where content comes from and where it is written, drawn as a two-stop
 * timeline with an arrowhead on the connector so the direction reads at a
 * glance. Shared by the wizard sidebar and the write confirmation, so the
 * route looks the same everywhere it is restated.
 */
export function RouteTimeline({
  fromLabel = "Source",
  fromName,
  toLabel = "Destination",
  toName,
  size = "sm",
  className,
}: RouteTimelineProps) {
  const md = size === "md";
  const labelClass = cn(
    "font-semibold uppercase tracking-wide",
    md ? "text-xs" : "text-[10px]",
  );
  const nameClass = cn(
    "font-medium break-words",
    md ? "text-sm text-foreground" : "text-xs",
  );
  const dotClass = md ? "size-2.5" : "size-2";
  const sepClass = md ? "w-4 shrink-0" : "w-3.5 shrink-0";

  return (
    <Timeline.Root
      size="sm"
      className={className}
      aria-label={`${fromLabel} ${fromName} to ${toLabel} ${toName}`}
    >
      <Timeline.Item>
        {/* Fixed-width column on both stops keeps the two dots on one line
            even though only this one carries the arrow. */}
        <Timeline.Separator className={sepClass}>
          <Timeline.Indicator size="sm" className={cn(dotClass, "bg-primary")} />
          <Timeline.Connector className="mt-1" />
          <ArrowDown
            aria-hidden="true"
            className={cn(
              "-mt-1 mb-1 shrink-0 text-muted-foreground",
              md ? "size-4" : "size-3.5",
            )}
          />
        </Timeline.Separator>
        <Timeline.Content className={cn("gap-0.5", md ? "pb-3" : "pb-2")}>
          <Timeline.Description className={cn(labelClass, "text-primary")}>
            {fromLabel}
          </Timeline.Description>
          <Timeline.Title className={nameClass}>{fromName}</Timeline.Title>
        </Timeline.Content>
      </Timeline.Item>
      <Timeline.Item>
        <Timeline.Separator className={sepClass}>
          <Timeline.Indicator
            size="sm"
            className={cn(dotClass, "bg-success-fg")}
          />
        </Timeline.Separator>
        {/* The timeline pads every stop; the last one needs none. */}
        <Timeline.Content className="gap-0.5 !pb-0">
          <Timeline.Description className={cn(labelClass, "text-success-fg")}>
            {toLabel}
          </Timeline.Description>
          <Timeline.Title className={nameClass}>{toName}</Timeline.Title>
        </Timeline.Content>
      </Timeline.Item>
    </Timeline.Root>
  );
}
