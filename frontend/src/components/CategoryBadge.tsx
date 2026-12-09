export default function CategoryBadge({ name, color }: { name: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
      <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
      {name}
    </span>
  )
}
