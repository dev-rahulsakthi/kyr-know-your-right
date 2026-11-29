import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#FBFAF7] px-4 text-center text-[#1B1A17]">
      <div className="max-w-md rounded-[12px] border border-[#E7E4DD] bg-white p-8">
        <p className="text-sm font-semibold text-[#6B6860] tabular-nums">404</p>
        <h1 className="font-heading mt-2 text-[32px] font-semibold leading-tight text-[#1B1A17]">
          Page not found
        </h1>
        <p className="mt-3 text-base text-[#6B6860]">
          The page you requested does not exist. Return to KYR to ask a legal
          question or check a case status.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-[8px] bg-[#1F3A8A] px-5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#172D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A8A] focus-visible:ring-offset-2"
        >
          Go to KYR
        </Link>
      </div>
    </main>
  );
}
