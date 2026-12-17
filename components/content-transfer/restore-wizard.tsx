"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { useContentRestore } from "@/hooks/use-content-restore";
import { useEnvironments } from "@/hooks/use-environments";
import {
  ManifestError,
  formatBytes,
  manifestDataTrees,
  readArchive,
  totalChunkCount,
  totalItemCount,
  type BackupManifest,
} from "@/lib/backup-archive";
import {
  MERGE_STRATEGY_OPTIONS,
  SCOPE_OPTIONS,
  canBeDestination,
  getEnvironmentId,
  getEnvironmentLabel,
  getEnvironmentTenantId,
  isDestructiveStrategy,
} from "@/lib/content-transfer";
import { ArrowLeft, ArrowRight, Pencil, RotateCcw, Upload, Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { AddLocalEnvironmentButton } from "./add-local-environment-button";
import { DockerIcon } from "./docker-icon";
import { EnvironmentOptionLabel } from "./environment-badge";
import { RestorePreview } from "./restore-preview";
import {
  TransferProgressDisplay,
  type ProgressStep,
} from "./transfer-progress";
import { DashboardLink } from "./dashboard-link";
import { RunOutcome } from "./run-outcome";
import { WriteConfirmDialog } from "./write-confirm-dialog";
import { WizardEnvironmentPanel, WizardShell } from "./wizard-shell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const STEPS = [
  { label: "Archive", description: "Choose a backup file" },
  { label: "Details", description: "What is in the package" },
  { label: "Destination", description: "Where it will be applied" },
  { label: "Preview", description: "Confirm the impact" },
  { label: "Progress", description: "Live restore status" },
];

const RESTORE_PROGRESS_STEPS: ProgressStep[] = [
  { key: "reading", label: "Read" },
  { key: "transferring", label: "Upload" },
  { key: "importing", label: "Import" },
];

export function RestoreWizard() {
  const router = useRouter();
  const {
    startRestore,
    phase,
    progress,
    error,
    detail,
    chunkSetsMetadata,
    cancellable,
    isRunning,
    cancel,
    reset,
    importStarted,
    unconfirmedCount,
    keepWatching,
  } = useContentRestore();
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

  const [currentStep, setCurrentStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [manifest, setManifest] = useState<BackupManifest | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [destinationId, setDestinationId] = useState<string | null>(null);
  // The Override Tree acknowledgement lives in this dialog and resets on
  // every opening, so it can never carry over to another archive or
  // destination.
  const [startConfirmOpen, setStartConfirmOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const environments = useEnvironments();
  const marketplaceEnvs = environments.filter((e) => e.kind === "marketplace");
  const dockerEnvs = environments.filter((e) => e.kind === "local-docker");
  const destEnv = environments.find(
    (e) => getEnvironmentId(e) === destinationId,
  );
  const destName = destEnv ? getEnvironmentLabel(destEnv) : "the destination";

  const dataTrees = manifest ? manifestDataTrees(manifest) : [];
  const destructivePaths = dataTrees
    .filter((dt) => isDestructiveStrategy(dt.mergeStrategy))
    .map((dt) => dt.itemPath);
  // The archive's own tenant id is the reliable way to spot a round trip;
  // display names can repeat across environments.
  const restoringIntoSource =
    !!manifest?.sourceTenantId &&
    !!destEnv &&
    manifest.sourceTenantId === getEnvironmentTenantId(destEnv);

  async function acceptFile(picked: File) {
    setFile(picked);
    setManifest(null);
    setManifestError(null);
    setIsParsing(true);
    try {
      // Reads only the central directory and manifest.json, so this stays
      // instant even for a multi-gigabyte archive.
      const archive = await readArchive(picked);
      setManifest(archive.manifest);
      await archive.close();
    } catch (err) {
      setManifestError(
        err instanceof ManifestError
          ? err.message
          : err instanceof Error
            ? err.message
            : String(err),
      );
    } finally {
      setIsParsing(false);
    }
  }

  async function startAndAdvance() {
    if (!file || !destinationId || !destEnv) return;
    setCurrentStep(4);
    await startRestore({
      file,
      destinationContextId: destinationId,
      destinationTenantName: getEnvironmentLabel(destEnv),
    });
  }

  /** Back to the destination step, archive still loaded. */
  function editSetup() {
    reset();
    setCurrentStep(2);
  }

  const hasUnsavedSetup = currentStep < 4 && !!file;

  const progressTitle =
    phase === "completed"
      ? "Restore complete"
      : phase === "failed"
        ? "Restore failed"
        : phase === "cancelled"
          ? "Restore cancelled"
          : phase === "unconfirmed"
            ? "Restore handed off"
            : "Restore in progress";

  const step0Valid = !!manifest && !manifestError;
  const step2Valid = !!destinationId;

  const wizardSteps = STEPS.map((step, i) => {
    if (i !== STEPS.length - 1) return step;
    if (phase === "completed") {
      return {
        ...step,
        status: "completed" as const,
        description: "Completed",
      };
    }
    if (phase === "failed") return { ...step, description: "Failed" };
    return step;
  });

  return (
    <WizardShell
      runNoun="restore"
      isRunning={isRunning}
      hasUnsavedSetup={hasUnsavedSetup}
      title="Restore from Backup"
      subtitle="Apply a previously downloaded package to an environment"
      steps={wizardSteps}
      currentStep={currentStep}
      aside={
        currentStep > 2 && destEnv ? (
          <WizardEnvironmentPanel
            heading="Destination"
            name={getEnvironmentLabel(destEnv)}
            tone="success"
          />
        ) : null
      }
      actions={
        <>
          {/* First step: no previous step, so Back leaves for the Dashboard. */}
          {currentStep === 0 ? (
            <DashboardLink
              variant="back-button"
              isRunning={isRunning}
              hasUnsavedSetup={hasUnsavedSetup}
              runNoun="restore"
            />
          ) : (
            <Button
              variant="outline"
              className="w-full"
              onClick={
                currentStep === 4
                  ? () => router.push("/")
                  : () => setCurrentStep((s) => s - 1)
              }
              disabled={currentStep === 4 && isRunning}
            >
              <ArrowLeft className="size-4 mr-2" />
              {currentStep === 4 ? "Back to Dashboard" : "Back"}
            </Button>
          )}

          {currentStep < 4 && (
            <Button
              className="w-full"
              onClick={
                currentStep === 3
                  ? () => setStartConfirmOpen(true)
                  : () => setCurrentStep((s) => s + 1)
              }
              disabled={
                (currentStep === 0 && !step0Valid) ||
                (currentStep === 2 && !step2Valid)
              }
            >
              {currentStep === 3 ? (
                <>
                  <Play className="size-4 mr-2" />
                  Start Restore…
                </>
              ) : (
                <>
                  Next
                  <ArrowRight className="size-4 ml-2" />
                </>
              )}
            </Button>
          )}

          {/* Once the import starts the button disappears; the warning in the
              card explains why it can't be stopped. */}
          {currentStep === 4 && isRunning && cancellable && (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setCancelConfirmOpen(true)}
            >
              Cancel restore
            </Button>
          )}

          {currentStep === 4 &&
            (phase === "completed" || phase === "unconfirmed") && (
              <Button
                className="w-full"
                onClick={() => {
                  router.push("/restore/new");
                  window.location.reload();
                }}
              >
                <RotateCcw className="size-4 mr-2" />
                New Restore
              </Button>
            )}
        </>
      }
    >
      {/* ── Step 0: Archive ─────────────────────────────────────────────── */}
      {currentStep === 0 && (
        <>
          <CardHeader>
            <CardTitle>Choose an Archive</CardTitle>
            <CardDescription>
              Select a .zip produced by this app&apos;s backup flow. Only the
              manifest is read now — nothing is uploaded yet.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) acceptFile(dropped);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-lg border-2 border-dashed p-10 text-center cursor-pointer transition-colors ${
                isDragging
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50"
              }`}
            >
              <Upload className="size-8 mx-auto text-muted-foreground mb-3" />
              <p className="text-sm font-medium">
                Drop a backup archive here
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                .zip files created by Create Backup
              </p>
              {/* The real keyboard/screen-reader entry point; the zone's own
                  click handler is a mouse convenience on top of it. */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                {file ? "Choose a different file…" : "Choose file…"}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,application/zip"
                aria-label="Backup archive"
                tabIndex={-1}
                className="sr-only"
                onChange={(e) => {
                  const picked = e.target.files?.[0];
                  if (picked) acceptFile(picked);
                  // Allow picking the same file again after an error.
                  e.target.value = "";
                }}
              />
            </div>

            {file && (
              <div className="rounded-lg border p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatBytes(file.size)}
                    </p>
                  </div>
                  {isParsing && <Spinner className="size-4" />}
                </div>
              </div>
            )}

            {manifestError && (
              <Alert variant="danger">
                <AlertDescription>{manifestError}</AlertDescription>
              </Alert>
            )}

            {manifest && !manifestError && (
              <Alert variant="success">
                <AlertDescription>
                  Archive read successfully — {dataTrees.length} path
                  {dataTrees.length === 1 ? "" : "s"},{" "}
                  {totalChunkCount(manifest)} chunk
                  {totalChunkCount(manifest) === 1 ? "" : "s"}.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </>
      )}

      {/* ── Step 1: Details ─────────────────────────────────────────────── */}
      {currentStep === 1 && manifest && (
        <>
          <CardHeader>
            <CardTitle>Archive Details</CardTitle>
            <CardDescription>
              Recorded when this package was created. None of it can be changed
              at restore time.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="rounded-lg border p-4 grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Label</p>
                <p className="text-sm font-medium">
                  {manifest.label || "Untitled backup"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Created</p>
                <p className="text-sm font-medium">
                  {manifest.createdAt
                    ? new Date(manifest.createdAt).toLocaleString()
                    : "Unknown"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Created by</p>
                <p className="text-sm font-medium">
                  {manifest.createdBy?.name || "Not recorded"}
                </p>
                {manifest.createdBy?.email && (
                  <p className="text-xs text-muted-foreground">
                    {manifest.createdBy.email}
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Source</p>
                <p className="text-sm font-medium">
                  {manifest.sourceTenantName || "Unknown"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Contents</p>
                <p className="text-sm font-medium">
                  {totalItemCount(manifest)} item
                  {totalItemCount(manifest) === 1 ? "" : "s"} across{" "}
                  {totalChunkCount(manifest)} chunk
                  {totalChunkCount(manifest) === 1 ? "" : "s"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Archive size</p>
                <p className="text-sm font-medium">
                  {file ? formatBytes(file.size) : "—"}
                </p>
              </div>
            </div>

            <div className="rounded-lg border p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-medium">Paths in this package</h4>
                <Badge colorScheme="neutral" size="sm">
                  {dataTrees.length} path{dataTrees.length === 1 ? "" : "s"}
                </Badge>
              </div>
              <div className="space-y-2">
                {dataTrees.map((item, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center gap-2 text-sm"
                  >
                    <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono break-all">
                      {item.itemPath}
                    </code>
                    <Badge colorScheme="primary" size="sm">
                      {SCOPE_OPTIONS.find((s) => s.value === item.scope)
                        ?.label ?? item.scope}
                    </Badge>
                    <Badge
                      colorScheme={
                        item.mergeStrategy === "OverrideExistingTree"
                          ? "danger"
                          : "neutral"
                      }
                      size="sm"
                    >
                      {MERGE_STRATEGY_OPTIONS.find(
                        (s) => s.value === item.mergeStrategy,
                      )?.label ?? item.mergeStrategy}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>

            <Alert variant="warning">
              <AlertDescription>
                Scope and merge strategy were frozen into the package when it
                was built. The restore replays them exactly — the only choice
                left is which environment to apply them to.
              </AlertDescription>
            </Alert>
          </CardContent>
        </>
      )}

      {/* ── Step 2: Destination ─────────────────────────────────────────── */}
      {currentStep === 2 && (
        <>
          <CardHeader>
            <CardTitle>Select Destination</CardTitle>
            <CardDescription>
              Choose the environment this package will be imported into.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 max-w-md">
              <Label htmlFor="restore-dest">Destination Environment</Label>
              <Select
                value={destinationId ?? ""}
                onValueChange={setDestinationId}
                disabled={environments.length === 0}
              >
                <SelectTrigger id="restore-dest" className="w-full">
                  <SelectValue placeholder="Select environment..." />
                </SelectTrigger>
                <SelectContent>
                  {marketplaceEnvs.map((env) => {
                    const id = getEnvironmentId(env);
                    return (
                      <SelectItem key={id} value={id}>
                        <EnvironmentOptionLabel env={env} />
                      </SelectItem>
                    );
                  })}
                  {dockerEnvs.length > 0 && (
                    <SelectGroup>
                      <SelectLabel className="flex items-center gap-1.5">
                        <DockerIcon className="size-3.5 shrink-0" />
                        Local Docker
                      </SelectLabel>
                      {dockerEnvs.map((env) => {
                        const id = getEnvironmentId(env);
                        const selectable = canBeDestination(env);
                        return (
                          <SelectItem
                            key={id}
                            value={id}
                            disabled={!selectable}
                          >
                            <EnvironmentOptionLabel
                              env={env}
                              disabledAsDestination={!selectable}
                            />
                          </SelectItem>
                        );
                      })}
                    </SelectGroup>
                  )}
                </SelectContent>
              </Select>
              {destEnv && (
                <p className="text-xs text-muted-foreground truncate">
                  {destEnv.kind === "marketplace"
                    ? `Context: ${destEnv.context.preview}`
                    : destEnv.baseUrl}
                </p>
              )}
              <AddLocalEnvironmentButton />
            </div>

            {restoringIntoSource && (
              <Alert variant="warning">
                <AlertDescription>
                  This archive was created from{" "}
                  <span className="font-medium">
                    {manifest?.sourceTenantName}
                  </span>
                  , which is the environment you have selected. Restoring rolls
                  this content back to how it looked when the backup was taken.
                </AlertDescription>
              </Alert>
            )}

            {environments.length === 0 && (
              <Alert variant="warning">
                <AlertDescription>
                  No environments found in application context. Ensure this app
                  has been granted access to SitecoreAI environments in the
                  Sitecore Cloud Portal.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </>
      )}

      {/* ── Step 3: Preview ─────────────────────────────────────────────── */}
      {currentStep === 3 && manifest && (
        <>
          <CardHeader>
            <CardTitle>Preview and Confirm</CardTitle>
            <CardDescription>
              What this package will do to {destName}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RestorePreview
              manifest={manifest}
              destinationContextId={destinationId}
              destinationName={destName}
            />
            <div className="flex justify-end gap-2 border-t pt-4 mt-6">
              <Button variant="outline" onClick={() => setCurrentStep(2)}>
                <ArrowLeft className="size-4 mr-2" />
                Back
              </Button>
              <Button onClick={() => setStartConfirmOpen(true)}>
                <Play className="size-4 mr-2" />
                Start Restore…
              </Button>
            </div>
          </CardContent>
        </>
      )}

      {/* ── Step 4: Progress ────────────────────────────────────────────── */}
      {currentStep === 4 && (
        <>
          <CardHeader>
            <CardTitle>{progressTitle}</CardTitle>
            <CardDescription>
              {isRunning
                ? `The backup is uploaded to ${destName}, then imported. Keep this tab open until it finishes.`
                : `Into ${destName}`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <TransferProgressDisplay
              phase={phase}
              progress={progress}
              detail={detail}
              chunkSetsMetadata={chunkSetsMetadata}
              transferId={null}
              steps={RESTORE_PROGRESS_STEPS}
            />

            {isRunning && !cancellable && (
              <Alert variant="warning">
                <AlertDescription>
                  Importing into {destName}. This step has to finish once it
                  starts, so it can&apos;t be cancelled. Keep this tab open.
                </AlertDescription>
              </Alert>
            )}

            <RunOutcome
              phase={phase}
              runNoun="restore"
              destinationName={destName}
              error={error}
              importStarted={importStarted}
              unconfirmedCount={unconfirmedCount}
              actions={
                phase === "failed" || phase === "cancelled" ? (
                  <>
                    <Button size="sm" onClick={startAndAdvance}>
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

            {phase === "completed" && (
              <>
                <Separator />
                <Alert variant="success">
                  <AlertDescription>
                    Restore complete. The imported package remains on {destName}{" "}
                    as a retained source file — Sitecore keeps it for import
                    history and it cannot be removed through the Marketplace
                    SDK.
                  </AlertDescription>
                </Alert>
              </>
            )}
          </CardContent>
        </>
      )}
      <WriteConfirmDialog
        open={startConfirmOpen}
        onOpenChange={setStartConfirmOpen}
        onConfirm={() => {
          setStartConfirmOpen(false);
          startAndAdvance();
        }}
        title={`Restore into ${destName}?`}
        description={
          <>
            {dataTrees.length} path{dataTrees.length !== 1 ? "s" : ""} from the
            backup
            {manifest?.sourceTenantName ? (
              <>
                {" "}of{" "}
                <span className="font-medium text-foreground">
                  {manifest.sourceTenantName}
                </span>
              </>
            ) : null}{" "}
            will be imported into{" "}
            <span className="font-medium text-foreground">{destName}</span>.
            This can&apos;t be undone from this app.
          </>
        }
        destructivePaths={destructivePaths}
        destructiveExplanation={
          <>
            <span className="font-medium text-foreground">Override Tree</span>{" "}
            deletes items in {destName} that aren&apos;t in the backup. The
            archive can&apos;t be read ahead of time, so they can&apos;t be
            listed. It applies under:
          </>
        }
        confirmLabel="Start Restore"
      />

      <AlertDialog open={cancelConfirmOpen} onOpenChange={setCancelConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="pb-2">Cancel this restore?</AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground">
              Nothing has been imported into {destName} yet, so cancelling now
              leaves it unchanged. You can start the restore again afterwards.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="pt-2">
            <AlertDialogCancel>Keep restoring</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                // The import may have started while the dialog was open; the
                // hook refuses the cancel then, and the card says why.
                cancel();
              }}
            >
              Cancel restore
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </WizardShell>
  );
}
