export default function Loading() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-sunken px-4">
      <div className="w-full max-w-[720px] space-y-4 rounded-xl border border-line bg-white p-6">
        <div className="h-6 w-48 animate-pulse rounded-lg bg-line" />
        <div className="h-4 w-full animate-pulse rounded-lg bg-sidebar" />
        <div className="h-4 w-5/6 animate-pulse rounded-lg bg-sidebar" />
      </div>
    </main>
  );
}
