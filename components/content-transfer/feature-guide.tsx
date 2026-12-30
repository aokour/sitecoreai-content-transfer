"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  MERGE_STRATEGY_OPTIONS,
  SCOPE_OPTIONS,
  isDestructiveStrategy,
} from "@/lib/content-transfer";
import { LOCAL_DOCKER_ENABLED } from "@/lib/feature-flags";
import { AlertTriangle, CircleHelp } from "lucide-react";
import { useState, type ReactNode, type Ref } from "react";

export type GuideTopic = "workflows" | "items" | "strategies" | "running";

/** Term and explanation pairs, the guide's one repeating shape. */
function Terms({
  items,
}: {
  items: { term: ReactNode; description: ReactNode }[];
}) {
  return (
    <dl className="space-y-3 text-sm">
      {items.map((item, i) => (
        <div key={i}>
          <dt className="font-medium">{item.term}</dt>
          <dd className="mt-0.5 text-muted-foreground">{item.description}</dd>
        </div>
      ))}
    </dl>
  );
}

interface FeatureGuideProps {
  /** Section opened first: the one about the screen the user is on. */
  topic?: GuideTopic;
  triggerLabel?: string;
  /** In the compact wizard sidebar, show only the icon (still labelled). */
  compact?: boolean;
  triggerRef?: Ref<HTMLButtonElement>;
  className?: string;
  /** Pass both to control the guide from outside (the Dashboard does). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Shows a button that swaps the guide for the first-run overview. */
  onShowOverview?: () => void;
}

/**
 * Reference for every feature, reachable from the Dashboard and from each
 * wizard step. It opens over the page, so nothing set up in a wizard is lost.
 */
export function FeatureGuide({
  topic = "workflows",
  triggerLabel = "How it works",
  compact = false,
  triggerRef,
  className,
  open: controlledOpen,
  onOpenChange,
  onShowOverview,
}: FeatureGuideProps) {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = controlledOpen ?? ownOpen;
  const [section, setSection] = useState<string>(topic);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) setSection(topic);
        setOwnOpen(next);
        onOpenChange?.(next);
      }}
    >
      <SheetTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          size="sm"
          title={compact ? triggerLabel : undefined}
          className={className}
        >
          <CircleHelp />
          <span className={compact ? "lg:max-2xl:sr-only" : undefined}>
            {triggerLabel}
          </span>
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b pr-14">
          <SheetTitle>How Content Transfer works</SheetTitle>
          <SheetDescription>
            What each feature does and when to use it.
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-2 pb-6">
          <Accordion
            type="single"
            collapsible
            value={section}
            onValueChange={setSection}
          >
            <AccordionItem value="workflows">
              <AccordionTrigger className="text-sm font-semibold">
                Transfer, backup or restore?
              </AccordionTrigger>
              <AccordionContent>
                <Terms
                  items={[
                    {
                      term: "Transfer",
                      description:
                        "Copies items straight from one environment into another. Use it to promote content, for example from QA to production.",
                    },
                    {
                      term: "Backup",
                      description:
                        "Saves items from one environment as a .zip on your computer. It only reads, so the environment isn't changed.",
                    },
                    {
                      term: "Restore",
                      description:
                        "Imports a backup .zip into any environment you have access to, including the one it came from.",
                    },
                    ...(LOCAL_DOCKER_ENABLED
                      ? [
                          {
                            term: "Local Docker environments",
                            description:
                              "Add a local Sitecore instance from the environment list, then use it like any other environment.",
                          },
                        ]
                      : []),
                  ]}
                />
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="items">
              <AccordionTrigger className="text-sm font-semibold">
                Choosing items
              </AccordionTrigger>
              <AccordionContent>
                <Terms
                  items={[
                    {
                      term: "Compare the two trees",
                      description:
                        "In a transfer, source and destination sit side by side. An amber dot marks an item that differs, and a faded row marks one that isn't in that environment.",
                    },
                    {
                      term: "Field Comparison",
                      description:
                        "In a transfer, select an item, then open Field Comparison under the trees to see which fields differ.",
                    },
                    {
                      term: "Add one item",
                      description:
                        "Point at a row and choose Add. You pick its scope and merge strategy as you add it.",
                    },
                    {
                      term: "Add all children",
                      description:
                        "Open a folder to add everything directly inside it, without the folder itself. Use Exclude on a row to leave that item out.",
                    },
                    {
                      term: "Show template names",
                      description:
                        "Each item's template is shown at the end of its row. Turn this off to give long item names more room.",
                    },
                    {
                      term: "Keyboard",
                      description: (
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          <span className="inline-flex items-center gap-1">
                            <Kbd>↑</Kbd>
                            <Kbd>↓</Kbd> move
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Kbd>→</Kbd> open
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Kbd>←</Kbd> close
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Kbd>Enter</Kbd> select
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Kbd>A</Kbd> add or exclude
                          </span>
                        </span>
                      ),
                    },
                  ]}
                />
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="strategies">
              <AccordionTrigger className="text-sm font-semibold">
                Scope and merge strategy
              </AccordionTrigger>
              <AccordionContent className="space-y-5">
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Scope decides how much of the tree is included.
                  </p>
                  <Terms
                    items={SCOPE_OPTIONS.map((o) => ({
                      term: o.label,
                      description: o.description,
                    }))}
                  />
                </div>
                <div className="space-y-2 border-t pt-4">
                  <p className="text-sm text-muted-foreground">
                    Merge strategy decides what happens when an item is already
                    in the destination. A backup saves this choice and applies
                    it when you restore.
                  </p>
                  <Terms
                    items={MERGE_STRATEGY_OPTIONS.map((o) => ({
                      term: isDestructiveStrategy(o.value) ? (
                        <span className="flex items-center gap-1.5">
                          {o.label}
                          <AlertTriangle
                            className="size-3.5 text-danger-fg"
                            aria-hidden
                          />
                          <span className="text-xs font-normal text-danger-fg">
                            Can delete items
                          </span>
                        </span>
                      ) : (
                        o.label
                      ),
                      description: o.description,
                    }))}
                  />
                </div>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="running">
              <AccordionTrigger className="text-sm font-semibold">
                Running it safely
              </AccordionTrigger>
              <AccordionContent>
                <Terms
                  items={[
                    {
                      term: "Nothing is written until you confirm",
                      description:
                        "Review shows what will change in the destination, and you confirm once more before a transfer or restore starts.",
                    },
                    {
                      term: "There is no undo",
                      description:
                        "If you may need the destination's current content again, back it up before you transfer or restore over it.",
                    },
                    {
                      term: "Cancelling",
                      description:
                        "You can cancel a transfer or restore until the import begins. After that it has to finish. A backup can be cancelled at any time.",
                    },
                    {
                      term: "Keep the tab open",
                      description:
                        "Content moves through your browser, so closing the tab can leave a run unfinished. Past runs aren't listed anywhere, so note the result before you leave.",
                    },
                  ]}
                />
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
        {onShowOverview && (
          <SheetFooter className="border-t">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onShowOverview}
            >
              Show the overview again
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
