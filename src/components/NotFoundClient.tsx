"use client";

import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";

export default function NotFoundClient() {
  const { t, uiLanguage } = useLanguage();
  return (
    <main
      lang={uiLanguage === "xx" ? "en" : uiLanguage}
      className="flex min-h-dvh flex-col items-center justify-center bg-sunken px-4 text-center text-ink"
    >
      <div className="w-full max-w-md rounded-xl border border-line bg-white p-6 sm:p-8">
        <p className="text-body-sm font-semibold text-subtle tabular-nums">
          {t("notFound.code")}
        </p>
        <h1 className="font-heading mt-2 text-title-lg font-semibold leading-tight text-ink sm:text-display">
          {t("notFound.title")}
        </h1>
        <p className="mt-3 text-body text-subtle">
          {t("notFound.description")}
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-5 text-body-sm font-semibold text-white transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("notFound.goHome")}
        </Link>
      </div>
    </main>
  );
}
