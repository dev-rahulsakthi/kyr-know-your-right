"use client";

import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";

export default function NotFoundClient() {
  const { t, uiLanguage } = useLanguage();
  return (
    <main
      lang={uiLanguage === "xx" ? "en" : uiLanguage}
      className="flex min-h-dvh flex-col items-center justify-center bg-[#FBFAF7] px-4 text-center text-[#1B1A17]"
    >
      <div className="w-full max-w-md rounded-[12px] border border-[#E7E4DD] bg-white p-6 sm:p-8">
        <p className="text-sm font-semibold text-[#6B6860] tabular-nums">
          {t("notFound.code")}
        </p>
        <h1 className="font-heading mt-2 text-[26px] font-semibold leading-tight text-[#1B1A17] sm:text-[32px]">
          {t("notFound.title")}
        </h1>
        <p className="mt-3 text-base text-[#6B6860]">
          {t("notFound.description")}
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-[8px] bg-[#1F3A8A] px-5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#172D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2"
        >
          {t("notFound.goHome")}
        </Link>
      </div>
    </main>
  );
}
