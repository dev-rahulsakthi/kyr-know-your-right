export default function Loading() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#FBFAF7] px-4">
      <div className="w-full max-w-[720px] space-y-4 rounded-[12px] border border-[#E7E4DD] bg-white p-6">
        <div className="h-6 w-48 animate-pulse rounded-[8px] bg-[#E7E4DD]" />
        <div className="h-4 w-full animate-pulse rounded-[8px] bg-[#F2F0EB]" />
        <div className="h-4 w-5/6 animate-pulse rounded-[8px] bg-[#F2F0EB]" />
      </div>
    </main>
  );
}
