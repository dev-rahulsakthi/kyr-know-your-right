"use client";

import React, { Suspense } from "react";
import ErrorBoundary from "@/components/ErrorBoundary";
import KyrWorkspace from "@/components/KyrWorkspace";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-[#FAFAF9] text-[#475569]">
          Loading KYR...
        </div>
      }
    >
      <ErrorBoundary>
        <KyrWorkspace />
      </ErrorBoundary>
    </Suspense>
  );
}
