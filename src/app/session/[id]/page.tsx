import React, { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { SessionRunner } from "@/components/SessionRunner";

async function SessionContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SessionRunner sessionId={id} />;
}

export default function SessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <AppShell
      title="Assessment Workspace"
      subtitle="ERCT practice, case study, and examination runner"
    >
      <Suspense
        fallback={
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Loading assessment session...
          </div>
        }
      >
        <SessionContent params={params} />
      </Suspense>
    </AppShell>
  );
}
