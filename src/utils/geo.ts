export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_METERS = 6371000;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Haversine distance between two GPS coordinates in meters */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

/** Initial compass bearing (0..360 deg) from point a to point b */
export function bearingDegrees(a: LatLng, b: LatLng): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Smallest angular difference between two headings in degrees (0..180) */
export function angularDiffDegrees(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/**
 * Check if a hazard lies within the vehicle's forward travel cone (not on a side street behind or perpendicular).
 * Speed-adjusted alert lead distance scales warning radius smoothly from 60m (city) to 140m (faster roads).
 */
export function isHazardAheadOnHeading(
  vehiclePos: LatLng,
  headingDeg: number,
  hazardPos: LatLng,
  speedKmh: number,
  coneHalfAngleDeg = 42,
): { ahead: boolean; distance: number; bearingDiff: number; alertLeadMeters: number } {
  const dist = distanceMeters(vehiclePos, hazardPos);
  const brg = bearingDegrees(vehiclePos, hazardPos);
  const diff = angularDiffDegrees(headingDeg, brg);
  const alertLeadMeters = Math.max(60, Math.min(140, Math.round(speedKmh * 1.8)));

  return {
    ahead: diff <= coneHalfAngleDeg && dist <= alertLeadMeters,
    distance: Math.round(dist),
    bearingDiff: Math.round(diff),
    alertLeadMeters,
  };
}

/** Interpolate along a polyline corridor at fractional progress (0..1) */
export function samplePolyline(
  points: LatLng[],
  progress: number,
): { position: LatLng; heading: number; segmentIndex: number } {
  if (points.length < 2) {
    return { position: points[0] || { lat: 0, lng: 0 }, heading: 0, segmentIndex: 0 };
  }

  const segmentLengths: number[] = [];
  let totalLength = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const len = distanceMeters(points[i], points[i + 1]);
    segmentLengths.push(len);
    totalLength += len;
  }

  const clamped = Math.max(0, Math.min(1, progress));
  let target = clamped * totalLength;

  for (let i = 0; i < segmentLengths.length; i++) {
    const segLen = segmentLengths[i];
    if (target <= segLen || i === segmentLengths.length - 1) {
      const t = segLen > 0 ? Math.min(1, target / segLen) : 0;
      const start = points[i];
      const end = points[i + 1];
      return {
        position: {
          lat: start.lat + (end.lat - start.lat) * t,
          lng: start.lng + (end.lng - start.lng) * t,
        },
        heading: bearingDegrees(start, end),
        segmentIndex: i,
      };
    }
    target -= segLen;
  }

  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  return {
    position: last,
    heading: bearingDegrees(prev, last),
    segmentIndex: points.length - 2,
  };
}

/** Shortest perpendicular distance (meters) from point p to polyline path */
export function minDistanceToPath(point: LatLng, path: LatLng[]): number {
  if (path.length === 0) return Infinity;
  let min = Infinity;
  for (let i = 0; i < path.length; i++) {
    const d = distanceMeters(point, path[i]);
    if (d < min) min = d;
  }
  return min;
}
