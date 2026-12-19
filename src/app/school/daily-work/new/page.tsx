"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { DailyWorkForm } from "@/components/school/DailyWorkForm";
import { Alert, EmptyState, ErrorBanner, LinkButton, LoadingBlock, PageHeader } from "@/components/ui";
import { useApi } from "@/lib/hooks";
import type { DailyWork, Lookups } from "@/lib/types";

function NewDailyWork() {
  const sp = useSearchParams();
  const from = sp.get("from");
  const preset = { classId: sp.get("classId") ?? undefined, sectionId: sp.get("sectionId") ?? undefined, date: sp.get("date") ?? undefined };
  const lookups = useApi<Lookups>("/api/lookups");
  const source = useApi<DailyWork>(from ? `/api/daily-work/${encodeURIComponent(from)}` : null);
  const err = lookups.error ?? source.error;
  const ready = lookups.data && (!from || source.data);

  return (
    <>
      <PageHeader
        title={from ? "Duplicate daily work" : "Add daily work"}
        description={from ? "Copied from an earlier entry. Check the date and work, then save or publish." : "Homework or classwork for a class. Parents are notified when you publish."}
        back="/school/daily-work"
      />
      {err && <ErrorBanner message={err} onRetry={lookups.error ? lookups.reload : source.reload} />}
      {!ready || !lookups.data ? (
        !err && <LoadingBlock />
      ) : !lookups.data.currentYear ? (
        <EmptyState title="Academic year not set up" description="An admin must add the current academic year first." action={<LinkButton href="/school/academics">Set up</LinkButton>} />
      ) : lookups.data.classes.length === 0 ? (
        <EmptyState
          title={lookups.data.role === "teacher" ? "No classes assigned to you" : "No classes yet"}
          description={lookups.data.role === "teacher" ? "Ask your school admin to assign you to a class and section." : "Add classes and sections first."}
        />
      ) : (
        <>
          {source.data && (
            <div className="mb-4">
              <Alert tone="brand">The date is set to today. Nothing is sent to parents until you publish.</Alert>
            </div>
          )}
          <DailyWorkForm lookups={lookups.data} initial={source.data} duplicate={!!source.data} preset={preset} />
        </>
      )}
    </>
  );
}

export default function NewDailyWorkPage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <NewDailyWork />
    </Suspense>
  );
}
