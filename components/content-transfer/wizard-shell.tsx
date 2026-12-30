"use client";

import { ContentTransferMark } from "@/components/app-brand";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Stepper } from "@/components/ui/stepper";
import type { ReactNode } from "react";
import { DashboardLink, useBeforeUnloadGuard } from "./dashboard-link";
import { FeatureGuide, type GuideTopic } from "./feature-guide";

export interface WizardStep {
  label: string;
  description: string;
  status?: "completed" | "active" | "pending";
}

/**
 * Wizard layout classes, shared with transfer-wizard.tsx so the three flows
 * adapt the same way. From lg up the controls are a sticky sidebar; below that
 * the sidebar would leave the item trees unreadable, so it becomes a slim
 * sticky bar with the step, Back and Next. Between lg and 2xl the sidebar is
 * a compact column; the full-size one and wider padding start at 2xl.
 */
export const WIZARD_LAYOUT = {
  page: "flex min-h-screen flex-col bg-background lg:flex-row",
  aside:
    "sticky top-0 z-30 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b bg-card px-4 py-2 lg:h-screen lg:w-48 lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-3 lg:overflow-y-auto lg:border-r lg:border-b-0 lg:px-3 lg:py-3 2xl:w-64 2xl:gap-5 2xl:px-6 2xl:py-6",
  topRow: "flex w-full items-start justify-between gap-1",
  title: "flex min-w-40 flex-1 items-center gap-2 lg:flex-none",
  /** Parts of the sidebar there is no room for in the bar. */
  sidebarOnly: "hidden lg:block",
  subtitle:
    "hidden text-xs text-muted-foreground mt-1 leading-snug 2xl:block",
  mark: "size-6 shrink-0 rounded-[1.3px] ring-1 ring-black/10 dark:ring-white/15 lg:max-2xl:hidden",
  stepper: "hidden lg:flex lg:max-2xl:gap-1",
  /** Boxed route / environment summary. */
  panel: "rounded-md border bg-muted/30 p-2 2xl:p-3",
  actions:
    "grid w-full auto-cols-fr grid-flow-col gap-2 md:w-auto md:auto-cols-[minmax(8rem,auto)] lg:flex lg:w-full 2xl:flex-col " +
    // Compact sidebar: buttons share a row when their labels fit, else wrap.
    "lg:max-2xl:flex-wrap lg:max-2xl:gap-1.5 lg:max-2xl:*:h-8 lg:max-2xl:*:w-auto lg:max-2xl:*:flex-auto lg:max-2xl:*:gap-1 lg:max-2xl:*:px-2.5 lg:max-2xl:*:text-sm",
  // The bottom padding keeps the last control clear of the corner logo.
  main: "min-w-0 flex-1 p-2 pb-16 sm:p-4 sm:pb-16 2xl:p-8",
  card: "px-3 py-3 sm:px-4 sm:py-4 2xl:px-7 2xl:py-7",
} as const;

/** The stepper's stand-in where only the top bar is shown. */
export function CompactStep({
  steps,
  currentStep,
}: {
  steps: WizardStep[];
  currentStep: number;
}) {
  return (
    <p className="text-xs text-muted-foreground lg:hidden">
      Step {currentStep + 1} of {steps.length}: {steps[currentStep]?.label}
    </p>
  );
}

interface WizardShellProps {
  title: string;
  subtitle: string;
  steps: WizardStep[];
  currentStep: number;
  /** Rendered between the title and the navigation buttons, e.g. a route summary. */
  aside?: ReactNode;
  /** Navigation and any step-specific actions. */
  actions: ReactNode;
  children: ReactNode;
  /** "backup" | "restore", used in the leave-guard copy. */
  runNoun: string;
  /** A run is in flight: the Dashboard link locks and closing the tab asks first. */
  isRunning: boolean;
  /** Leaving would discard choices the user has made. */
  hasUnsavedSetup: boolean;
  /** Guide section that matches the current step. */
  guideTopic: GuideTopic;
}

/**
 * The sticky-sidebar-and-card layout shared by the backup and restore wizards.
 * Mirrors the transfer wizard's arrangement so the flows feel like one app,
 * without touching that component.
 */
export function WizardShell({
  title,
  subtitle,
  steps,
  currentStep,
  aside,
  actions,
  children,
  runNoun,
  isRunning,
  hasUnsavedSetup,
  guideTopic,
}: WizardShellProps) {
  useBeforeUnloadGuard(isRunning);
  return (
    <div className={WIZARD_LAYOUT.page}>
      <aside className={WIZARD_LAYOUT.aside}>
        <div className={WIZARD_LAYOUT.topRow}>
          <DashboardLink
            isRunning={isRunning}
            hasUnsavedSetup={hasUnsavedSetup}
            runNoun={runNoun}
          />
          <FeatureGuide
            topic={guideTopic}
            triggerLabel="Help"
            compact
            className="-mr-2"
          />
        </div>

        <div className={WIZARD_LAYOUT.title}>
          <ContentTransferMark className={WIZARD_LAYOUT.mark} />
          <div>
            <h1 className="text-sm font-semibold leading-tight">{title}</h1>
            <p className={WIZARD_LAYOUT.subtitle}>
              {subtitle}
            </p>
            <CompactStep steps={steps} currentStep={currentStep} />
          </div>
        </div>

        <Separator className={WIZARD_LAYOUT.sidebarOnly} />

        {aside && <div className={WIZARD_LAYOUT.sidebarOnly}>{aside}</div>}

        <div className={WIZARD_LAYOUT.actions}>{actions}</div>

        <Separator className={WIZARD_LAYOUT.sidebarOnly} />

        <Stepper
          steps={steps}
          currentStep={currentStep}
          orientation="vertical"
          className={WIZARD_LAYOUT.stepper}
        />
      </aside>

      <main className={WIZARD_LAYOUT.main}>
        <Card className={WIZARD_LAYOUT.card}>{children}</Card>
      </main>
    </div>
  );
}

/** A single labelled environment in the sidebar, matching the transfer
 *  wizard's route panel but for flows with only one environment. */
export function WizardEnvironmentPanel({
  heading,
  name,
  tone = "primary",
}: {
  heading: string;
  name: string;
  tone?: "primary" | "success";
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {heading}
      </p>
      <div className={WIZARD_LAYOUT.panel}>
        <div className="flex items-start gap-2">
          <span
            className={`mt-1.5 size-2 rounded-full shrink-0 ${
              tone === "success" ? "bg-success-fg" : "bg-primary"
            }`}
          />
          <p className="text-xs font-medium break-words">{name}</p>
        </div>
      </div>
    </div>
  );
}
