"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DashboardIntro } from "@/components/content-transfer/dashboard-intro";
import { FeatureGuide } from "@/components/content-transfer/feature-guide";
import { EnvironmentQuickLaunch } from "@/components/content-transfer/environment-quick-launch";
import { ContentTransferMark } from "@/components/app-brand";
import { useFirstRunTip } from "@/hooks/use-first-run-tip";
import {
  ArrowRight,
  Download,
  Layers,
  PackageOpen,
  Plus,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

export default function Dashboard() {
  const [introSeen, setIntroSeen] = useFirstRunTip("dashboard-intro");
  const guideButtonRef = useRef<HTMLButtonElement>(null);

  // Help on the Dashboard is one button: the short overview the first time,
  // the full guide after that. Each links to the other.
  const [help, setHelp] = useState<"intro" | "guide" | null>(null);

  function leaveIntro(next: "guide" | null) {
    setIntroSeen(true);
    setHelp(next);
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-6 py-8 max-w-7xl space-y-8 max-md:px-4 max-md:py-5 max-md:space-y-5">
        {/* Hero */}
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start gap-3">
            <ContentTransferMark className="size-9 shrink-0 rounded-[6.5px] ring-1 ring-black/10 dark:ring-white/15 mt-0.5" />
            <div>
              <h1 className="text-xl font-semibold">
                Manage SitecoreAI content
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Transfer content directly between environments, or use a local
                backup package that you can restore later.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 md:justify-end">
            <FeatureGuide
              triggerRef={guideButtonRef}
              triggerLabel={introSeen ? "How it works" : "New here? See how it works"}
              open={help === "guide"}
              onOpenChange={(open) =>
                setHelp(open ? (introSeen ? "guide" : "intro") : null)
              }
              onShowOverview={() => setHelp("intro")}
            />
            <Button size="sm" asChild>
              <Link href="/transfer/new">
                <Plus className="size-4 mr-2" />
                New Transfer
              </Link>
            </Button>
          </div>
        </div>

        <DashboardIntro
          open={help === "intro"}
          onClose={() => leaveIntro(null)}
          onOpenGuide={() => leaveIntro("guide")}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            // Unless the guide took over, return to the button that opened it.
            if (help !== "guide") guideButtonRef.current?.focus();
          }}
        />

        {/* Primary workflow: a live environment-to-environment transfer */}
        <Card className="border-primary/30 bg-primary/[0.02]">
          <CardHeader className="border-b">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Layers className="size-4" />
                </div>
                <div className="space-y-1">
                  <CardTitle>Transfer between environments</CardTitle>
                  <CardDescription>
                    Choose a source and destination to move content directly
                    between two SitecoreAI environments.
                  </CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <EnvironmentQuickLaunch />
          </CardContent>
        </Card>

        {/* Alternative workflow: portable local packages */}
        <Card>
          <CardHeader className="border-b">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <PackageOpen className="size-4" />
              </div>
              <div className="space-y-1">
                <CardTitle>Backup and restore</CardTitle>
                <CardDescription>
                  Save content to a local package you keep, then restore that
                  package to an environment when needed.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 pt-6 md:grid-cols-2">
            <div className="flex flex-col justify-between gap-5 rounded-lg border bg-muted/20 p-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Download className="size-4 text-primary" />
                  <h3 className="text-sm font-semibold">Create Backup</h3>
                </div>
                <p className="text-sm text-muted-foreground">
                  Package content from one environment into a downloadable
                  archive.
                </p>
              </div>
              <Button size="sm" variant="outline" className="w-fit" asChild>
                <Link href="/backup/new" prefetch={false}>
                  Start backup
                  <ArrowRight className="size-4 ml-2" />
                </Link>
              </Button>
            </div>

            <div className="flex flex-col justify-between gap-5 rounded-lg border bg-muted/20 p-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Upload className="size-4 text-primary" />
                  <h3 className="text-sm font-semibold">Restore Backup</h3>
                </div>
                <p className="text-sm text-muted-foreground">
                  Apply a previously downloaded package to an environment.
                </p>
              </div>
              <Button size="sm" variant="outline" className="w-fit" asChild>
                <Link href="/restore/new" prefetch={false}>
                  Start restore
                  <ArrowRight className="size-4 ml-2" />
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
