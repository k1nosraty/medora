export interface ChartPoint {
  x: number;
  y: number;
}

export function smoothPath(coords: ChartPoint[]): string {
  if (coords.length < 2) return "";
  let d = `M${coords[0]!.x.toFixed(1)},${coords[0]!.y.toFixed(1)}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const mx = (prev.x + curr.x) / 2;
    d += ` C${mx.toFixed(1)},${prev.y.toFixed(1)} ${mx.toFixed(1)},${curr.y.toFixed(1)} ${curr.x.toFixed(1)},${curr.y.toFixed(1)}`;
  }
  return d;
}

export function timeMinutes(time: string): number {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return h * 60 + m;
}
