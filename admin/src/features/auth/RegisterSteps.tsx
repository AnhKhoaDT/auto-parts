// Horizontal progress line: one dot per step, the reached ones in brand blue.
export default function RegisterSteps({ labels, current }: { labels: string[]; current: number }) {
  return (
    <ol className="flex border-b border-slate-200 pb-5">
      {labels.map((label, i) => (
        <li key={label} aria-current={i === current ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-2 px-1 text-center">
          {i > 0 && <span aria-hidden className={`absolute right-[calc(50%+14px)] top-1.5 h-px w-[calc(100%-28px)] ${i <= current ? "bg-sky-600" : "bg-slate-200"}`} />}
          <span aria-hidden className={`h-3 w-3 rounded-full ${i <= current ? "bg-sky-600" : "bg-slate-300"}`} />
          <span className={`text-xs sm:text-sm ${i === current ? "text-slate-900" : i < current ? "text-sky-700" : "text-slate-400"}`}>{label}</span>
        </li>
      ))}
    </ol>
  );
}
