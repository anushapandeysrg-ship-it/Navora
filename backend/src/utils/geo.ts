// Small geometry helpers. Coordinates are [longitude, latitude], as in GeoJSON.
export type Point = [number, number];

export function distanceKm([lng1, lat1]: Point, [lng2, lat2]: Point) {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

/** The point a given fraction (0 to 1) of the way along a path. */
export function pointAlong(path: Point[], fraction: number): Point {
  const lengths = path.slice(1).map((p, i) => distanceKm(path[i] as Point, p));
  let remaining = Math.min(Math.max(fraction, 0), 1) * lengths.reduce((a, b) => a + b, 0);
  for (const [i, length] of lengths.entries()) {
    if (remaining <= length && length > 0) {
      const [a, b] = [path[i] as Point, path[i + 1] as Point];
      const t = remaining / length;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    remaining -= length;
  }
  return path[path.length - 1] as Point;
}
