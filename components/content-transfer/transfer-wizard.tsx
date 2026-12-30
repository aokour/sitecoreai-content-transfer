"use client";

import { ContentTransferMark } from "@/components/app-brand";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Stepper } from "@/components/ui/stepper";
import { EnvironmentSelector } from "./environment-selector";
import { InlineItemSelector } from "./inline-item-selector";
import { CancelRunButton } from "./cancel-run-button";
import { DashboardLink, useBeforeUnloadGuard } from "./dashboard-link";
import { FeatureGuide, type GuideTopic } from "./feature-guide";
import { ItemSelectionSummary } from "./item-selection-summary";
import { CompactStep, WIZARD_LAYOUT } from "./wizard-shell";
import { RouteTimeline } from "./route-timeline";
import { RunOutcome } from "./run-outcome";
import { WriteConfirmDialog } from "./write-confirm-dialog";
import { TransferReview } from "./transfer-review";
import { RunTechnicalDetails, TransferProgressDisplay } from "./transfer-progress";
import { useContentTransfer } from "@/hooks/use-content-transfer";
import { useEnvironments } from "@/hooks/use-environments";
import type { ItemSelection } from "@/lib/content-transfer";
import {
  compileDataTrees,
  generateTransferId,
  isDestructiveStrategy,
  getEnvironmentId,
  getEnvironmentLabel,
} from "@/lib/content-transfer";
import { ArrowLeft, ArrowRight, Pencil, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

const STEPS = [
  { label: "Environments", description: "Select source & destination" },
  { label: "Items", description: "Configure content paths" },
  { label: "Review", description: "Confirm your transfer" },
  { label: "Progress", description: "Live transfer status" },
];

/** Guide section that matches each step. */
const STEP_GUIDE_TOPICS: GuideTopic[] = [
  "workflows",
  "items",
  "strategies",
  "running",
];

interface TransferWizardProps {
  initialSourceId?: string | null;
  initialDestinationId?: string | null;
}

export function TransferWizard({
  initialSourceId,
  initialDestinationId,
}: TransferWizardProps) {
  const router = useRouter();
  const {
    startTransfer,
    phase,
    progress,
    error,
    transferId,
    chunkSetsMetadata,
    isRunning,
    importStarted,
    failedAt,
    unconfirmedCount,
    keepWatching,
    cancel,
    cancellable,
    reset,
  } = useContentTransfer();

  // ── Step state ────────────────────────────────────────────────────────────
  // Dashboard quick-launch already collected a valid route, so do not ask the
  // user to confirm the same environments a second time. Direct/manual entry
  // still starts on the environment step.
  const [currentStep, setCurrentStep] = useState(() =>
    initialSourceId &&
    initialDestinationId &&
    initialSourceId !== initialDestinationId
      ? 1
      : 0,
  );

  // ── Form state ────────────────────────────────────────────────────────────
  const [sourceId, setSourceId] = useState<string | null>(
    initialSourceId ?? null,
  );
  const [destinationId, setDestinationId] = useState<string | null>(
    initialDestinationId ?? null,
  );
  const [label, setLabel] = useState("");
  const [selections, setSelections] = useState<ItemSelection[]>([]);
  // What actually gets sent to the API — "children" groups expanded.
  const dataTrees = useMemo(() => compileDataTrees(selections), [selections]);

  // ── Derived environment info ──────────────────────────────────────────────
  const environments = useEnvironments();

  const sourceEnv = environments.find((e) => getEnvironmentId(e) === sourceId);
  const destEnv = environments.find(
    (e) => getEnvironmentId(e) === destinationId,
  );

  // Reflect the transfer's final outcome on the last stepper step, instead of
  // leaving it as "active" once the transfer has actually finished/failed.
  const wizardSteps = STEPS.map((step, i) => {
    if (i !== STEPS.length - 1) return step;
    if (phase === "completed") {
      return {
        ...step,
        status: "completed" as const,
        description: "Completed",
      };
    }
    if (phase === "failed") {
      return { ...step, description: "Failed" };
    }
    return step;
  });

  // ── Validation ────────────────────────────────────────────────────────────
  const step0Valid =
    !!sourceId && !!destinationId && sourceId !== destinationId;
  const step1Valid =
    dataTrees.length > 0 &&
    dataTrees.every((item) => item.itemPath.trim().length > 0);

  // Guard so StrictMode double-invocation only fires startTransfer once
  const transferStartedRef = useRef(false);

  // Every run gets a fresh transferId, so "Try again" never collides with the
  // failed attempt's records on either environment.
  function launch() {
    if (!sourceId || !destinationId || !sourceEnv || !destEnv) return;
    transferStartedRef.current = true;
    startTransfer({
      transferId: generateTransferId(),
      label: label.trim() || "Content Transfer",
      sourceContextId: sourceId,
      destinationContextId: destinationId,
      sourceTenantName: getEnvironmentLabel(sourceEnv),
      destinationTenantName: getEnvironmentLabel(destEnv),
      dataTrees,
    });
  }

  // ── Kick off transfer when entering step 3 ────────────────────────────────
  useEffect(() => {
    if (currentStep === 3 && phase === "idle" && !transferStartedRef.current) {
      launch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep]);

  /** Same setup, new run. */
  function retry() {
    reset();
    launch();
  }

  /** Back to the item step with everything still selected. */
  function editSetup() {
    reset();
    transferStartedRef.current = false;
    setCurrentStep(1);
  }

  useBeforeUnloadGuard(isRunning);
  const hasUnsavedSetup =
    currentStep < 3 && (selections.length > 0 || currentStep > 0);

  const progressTitle =
    phase === "completed"
      ? "Transfer complete"
      : phase === "failed"
        ? "Transfer failed"
        : phase === "unconfirmed"
          ? "Transfer handed off"
          : phase === "cancelled"
            ? "Transfer cancelled"
            : "Transfer in progress";

  // ── Navigation ────────────────────────────────────────────────────────────
  // Leaving Review never starts the run directly: it goes through the
  // confirmation dialog, which is the only path into step 3.
  const [confirmOpen, setConfirmOpen] = useState(false);
  const sourceName = sourceEnv ? getEnvironmentLabel(sourceEnv) : "the source";
  const destinationName = destEnv
    ? getEnvironmentLabel(destEnv)
    : "the destination";

  function requestStart() {
    setConfirmOpen(true);
  }
  function confirmStart() {
    setConfirmOpen(false);
    setCurrentStep(3);
  }
  function goNext() {
    setCurrentStep((s) => Math.min(s + 1, 3));
  }
  function goBack() {
    setCurrentStep((s) => s - 1);
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className={WIZARD_LAYOUT.page}>
      {/* ── Sidebar — sticky so it never scrolls ─────────────────────────── */}
      <aside className={WIZARD_LAYOUT.aside}>
        <div className={WIZARD_LAYOUT.topRow}>
          <DashboardLink
            isRunning={isRunning}
            hasUnsavedSetup={hasUnsavedSetup}
            runNoun="transfer"
          />
          <FeatureGuide
            topic={STEP_GUIDE_TOPICS[currentStep]}
            triggerLabel="Help"
            compact
            className="-mr-2"
          />
        </div>

        {/* Page title */}
        <div className={WIZARD_LAYOUT.title}>
          <ContentTransferMark className={WIZARD_LAYOUT.mark} />
          <div>
            <h1 className="text-sm font-semibold leading-tight">
              New Content Transfer
            </h1>
            <p className={WIZARD_LAYOUT.subtitle}>
              Configure and start a content transfer between environments
            </p>
            <CompactStep steps={wizardSteps} currentStep={currentStep} />
          </div>
        </div>

        <Separator className={WIZARD_LAYOUT.sidebarOnly} />

        {/* Environment route — visible on steps 1–3 */}
        {currentStep > 0 && sourceEnv && destEnv && (
          <div className="hidden space-y-1.5 lg:block">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Transfer Route
            </p>
            <div className={WIZARD_LAYOUT.panel}>
              <RouteTimeline
                fromName={getEnvironmentLabel(sourceEnv)}
                toName={getEnvironmentLabel(destEnv)}
              />
            </div>
          </div>
        )}

        {/* Navigation buttons */}
        <div className={WIZARD_LAYOUT.actions}>
          {/* Back button — on the first step there is no previous step, so
              it leaves for the Dashboard (with the same discard check). */}
          {currentStep === 0 ? (
            <DashboardLink
              variant="back-button"
              isRunning={isRunning}
              hasUnsavedSetup={hasUnsavedSetup}
              runNoun="transfer"
            />
          ) : (
            <Button
              variant="outline"
              className="w-full"
              onClick={currentStep === 3 ? () => router.push("/") : goBack}
              disabled={currentStep === 3 && isRunning}
            >
              <ArrowLeft className="size-4 mr-2" />
              {currentStep === 3 ? "Back to Dashboard" : "Back"}
            </Button>
          )}

          {/* Forward navigation for steps 0–2 */}
          {currentStep < 3 && (
            <Button
              className="w-full"
              onClick={currentStep === 2 ? requestStart : goNext}
              disabled={
                (currentStep === 0 && !step0Valid) ||
                (currentStep === 1 && !step1Valid)
              }
            >
              {currentStep === 2 ? "Start Transfer…" : "Next"}
              {currentStep !== 2 && <ArrowRight className="size-4 ml-2" />}
            </Button>
          )}

          {/* Cancel while it is still safe; afterwards the card explains why
              the run has to finish. */}
          {currentStep === 3 && isRunning && cancellable && (
            <CancelRunButton
              runNoun="transfer"
              onCancel={cancel}
              confirmDescription={
                <>
                  Nothing has been imported into {destinationName} yet, so
                  cancelling now leaves it unchanged. You can start the
                  transfer again afterwards.
                </>
              }
            />
          )}

          {/* Step 3 completion actions */}
          {currentStep === 3 && (phase === "completed" || phase === "unconfirmed") && (
            <Button
              className="w-full"
              onClick={() => {
                router.push("/transfer/new");
                window.location.reload();
              }}
            >
              <RotateCcw className="size-4 mr-2" />
              New Transfer
            </Button>
          )}
        </div>

        <Separator className={WIZARD_LAYOUT.sidebarOnly} />

        {/* Vertical stepper */}
        <Stepper
          steps={wizardSteps}
          currentStep={currentStep}
          orientation="vertical"
          className={WIZARD_LAYOUT.stepper}
        />
      </aside>

      {/* ── Main content ─────────────────────────────────────────────────── */}
      <main className={WIZARD_LAYOUT.main}>
        <Card className={WIZARD_LAYOUT.card}>
          {/* ── Step 0: Environments ───────────────────────────────────── */}
          {currentStep === 0 && (
            <>
              <CardHeader>
                <CardTitle>Select Environments</CardTitle>
                <CardDescription>
                  Choose the source environment to transfer content from and the
                  destination environment to transfer content to.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <EnvironmentSelector
                  environments={environments}
                  sourceId={sourceId}
                  destinationId={destinationId}
                  onSourceChange={setSourceId}
                  onDestinationChange={setDestinationId}
                />
                {environments.length === 0 && (
                  <Alert variant="warning">
                    <AlertDescription>
                      No environments found in application context. Ensure this
                      app has been granted access to SitecoreAI environments in
                      the Sitecore Cloud Portal.
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </>
          )}

          {/* ── Step 1: Items ──────────────────────────────────────────── */}
          {currentStep === 1 && (
            <>
              <CardContent>
                <InlineItemSelector
                  items={selections}
                  onChange={setSelections}
                  sourceContextId={sourceId}
                  destinationContextId={destinationId}
                  sourceEnvName={
                    sourceEnv ? getEnvironmentLabel(sourceEnv) : undefined
                  }
                  destinationEnvName={
                    destEnv ? getEnvironmentLabel(destEnv) : undefined
                  }
                  label={label}
                  onLabelChange={setLabel}
                />
              </CardContent>
            </>
          )}

          {/* ── Step 2: Review ─────────────────────────────────────────── */}
          {currentStep === 2 && (
            <>
              <CardHeader>
                <CardTitle>Review Transfer</CardTitle>
                <CardDescription>
                  Check what this transfer will write into {destinationName}{" "}
                  before you start it.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <TransferReview
                  selections={selections}
                  label={label}
                  sourceName={sourceName}
                  destinationName={destinationName}
                  destinationContextId={destinationId}
                  onEditEnvironments={() => setCurrentStep(0)}
                  onEditItems={() => setCurrentStep(1)}
                />
                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button variant="outline" onClick={goBack}>
                    <ArrowLeft className="size-4 mr-2" />
                    Back
                  </Button>
                  <Button onClick={requestStart}>Start Transfer…</Button>
                </div>
              </CardContent>
            </>
          )}

          {/* ── Step 3: Progress ───────────────────────────────────────── */}
          {currentStep === 3 && (
            <>
              <CardHeader>
                <CardTitle>{progressTitle}</CardTitle>
                <CardDescription>
                  {isRunning
                    ? `Copying content from ${sourceName} into ${destinationName}. Keep this tab open until it finishes.`
                    : `${sourceName} → ${destinationName}`}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <TransferProgressDisplay
                  phase={phase}
                  progress={progress}
                  stoppedAt={failedAt}
                />

                {isRunning && !cancellable && (
                  <p role="status" className="text-sm text-muted-foreground">
                    Importing into {destinationName}. This step has to finish
                    once it starts, so it can&apos;t be cancelled. Keep this tab
                    open.
                  </p>
                )}

                <RunOutcome
                  phase={phase}
                  runNoun="transfer"
                  destinationName={destinationName}
                  error={error}
                  importStarted={importStarted}
                  unconfirmedCount={unconfirmedCount}
                  completedSummary={
                    <p>
                      {dataTrees.length} path{dataTrees.length !== 1 ? "s" : ""}{" "}
                      from{" "}
                      <span className="font-medium">{sourceName}</span> imported
                      into{" "}
                      <span className="font-medium">{destinationName}</span>.
                    </p>
                  }
                  actions={
                    phase === "failed" || phase === "cancelled" ? (
                      <>
                        <Button size="sm" onClick={retry}>
                          <RotateCcw className="size-4 mr-2" />
                          {phase === "cancelled" ? "Start again" : "Try again"}
                        </Button>
                        <Button size="sm" variant="outline" onClick={editSetup}>
                          <Pencil className="size-4 mr-2" />
                          Edit setup
                        </Button>
                      </>
                    ) : phase === "unconfirmed" ? (
                      <Button size="sm" onClick={keepWatching}>
                        Keep waiting
                      </Button>
                    ) : null
                  }
                />

                <RunTechnicalDetails
                  chunkSetsMetadata={chunkSetsMetadata}
                  transferId={transferId}
                />

                {/* Label */}
                {label && (
                  <div className="rounded-lg border p-4">
                    <h4 className="text-sm font-medium mb-1">Label</h4>
                    <p className="text-sm text-muted-foreground">{label}</p>
                  </div>
                )}

                {/* Items */}
                <ItemSelectionSummary selections={selections} />
              </CardContent>
            </>
          )}
        </Card>
      </main>

      <WriteConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onConfirm={confirmStart}
        title={`Write to ${destinationName}?`}
        route={{ fromName: sourceName, toName: destinationName }}
        description={
          <>
            {dataTrees.length} path{dataTrees.length !== 1 ? "s" : ""} will be
            copied. This can&apos;t be undone from this app.
          </>
        }
        destructivePaths={selections
          .filter((s) => isDestructiveStrategy(s.mergeStrategy))
          .map((s) => (s.kind === "item" ? s.itemPath : `${s.parentPath}/*`))}
        destructiveExplanation={
          <>
            <span className="font-medium text-foreground">Override Tree</span>{" "}
            deletes items in {destinationName} that aren&apos;t in {sourceName},
            under:
          </>
        }
        confirmLabel="Start Transfer"
      />
    </div>
  );
}
