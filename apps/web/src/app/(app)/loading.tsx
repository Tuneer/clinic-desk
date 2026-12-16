export default function Loading() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="mb-6 space-y-2.5">
        <div className="h-3 w-24 rounded bg-slate-200" />
        <div className="h-7 w-56 rounded bg-slate-200" />
        <div className="h-3.5 w-80 max-w-full rounded bg-slate-100" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-[104px] rounded-2xl border border-slate-200/80 bg-white"
          />
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="h-72 rounded-2xl border border-slate-200/80 bg-white lg:col-span-3" />
        <div className="h-72 rounded-2xl border border-slate-200/80 bg-white lg:col-span-2" />
      </div>
    </div>
  );
}
