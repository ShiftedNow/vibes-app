/** People share coarse map squares, so pins in the same square fan out around its centre. */
export function spread<P extends { cell: { lat: number; lng: number } }>(pins: P[]): (P & { at: { latitude: number; longitude: number } })[] {
  const seen = new Map<string, number>(), key = (p: P) => `${p.cell.lat},${p.cell.lng}`, size = new Map<string, number>();
  for (const p of pins) size.set(key(p), (size.get(key(p)) ?? 0) + 1);
  return pins.map((p) => {
    const i = seen.get(key(p)) ?? 0, n = size.get(key(p))!; seen.set(key(p), i + 1);
    const r = n === 1 ? 0 : 0.0028, a = (i / n) * 2 * Math.PI;
    return { ...p, at: { latitude: p.cell.lat + r * Math.sin(a), longitude: p.cell.lng + (r * Math.cos(a)) / Math.max(0.2, Math.cos((p.cell.lat * Math.PI) / 180)) } };
  });
}
