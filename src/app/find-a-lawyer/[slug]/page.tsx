"use client";

import React, { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import ErrorBoundary from "@/components/ErrorBoundary";
import KyrWorkspace from "@/components/KyrWorkspace";

function FindLawyerProfileRouteInner() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const slug = typeof params?.slug === "string" ? params.slug : "";
  const name = searchParams.get("name") || "";

  return (
    <KyrWorkspace
      initialTab="lawyer"
      initialLawyerSlug={slug}
      initialLawyerName={name}
    />
  );
}

export default function LawyerProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-[#FAFAF9] text-[#475569]">
          Loading KYR...
        </div>
      }
    >
      <ErrorBoundary>
        <FindLawyerProfileRouteInner />
      </ErrorBoundary>
    </Suspense>
  );
}
