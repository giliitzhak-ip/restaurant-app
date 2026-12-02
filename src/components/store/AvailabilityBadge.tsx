export function AvailabilityBadge({ available }: { available: number }) {
  if (available <= 0) return <span className="badge bg-slate-100 text-slate-600">אזל מהמלאי</span>;
  if (available <= 3) return <span className="badge bg-amber-100 text-amber-800">נותרו {available}</span>;
  return <span className="badge bg-teal-50 text-teal-600">במלאי</span>;
}
