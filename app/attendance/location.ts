import type { LocationClass } from "./scoring";

type Coordinates = { latitude: number; longitude: number };
type Point = { east: number; north: number };

const radians = Math.PI / 180;
const labRadius = 100;
// Allow for floating point error at tangencies, in metres.
const epsilon = 1e-8;

function validCoordinates(point: Coordinates) {
  return Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180;
}

function project(origin: Coordinates, reading: Coordinates) {
  const start = origin.latitude * radians;
  const end = reading.latitude * radians;
  const delta = (reading.longitude - origin.longitude) * radians;
  const haversine = Math.sin((end - start) / 2) ** 2 + Math.cos(start) * Math.cos(end) * Math.sin(delta / 2) ** 2;
  const distance = 2 * 6371000 * Math.asin(Math.sqrt(Math.min(1, haversine)));
  const bearing = Math.atan2(
    Math.sin(delta) * Math.cos(end),
    Math.cos(start) * Math.sin(end) - Math.sin(start) * Math.cos(end) * Math.cos(delta),
  );
  return { distance, east: distance * Math.sin(bearing), north: distance * Math.cos(bearing) };
}

// Synthetic polygon vertices are metre offsets from the scheduled building.
export function classifyLocation(
  reading: (Coordinates & { accuracy: number }) | null,
  building: Coordinates,
  campus: readonly Point[],
): LocationClass {
  if (
    !reading ||
    !validCoordinates(reading) ||
    !validCoordinates(building) ||
    !Number.isFinite(reading.accuracy) ||
    reading.accuracy < 0 ||
    campus.length < 3 ||
    campus.some(({ east, north }) => !Number.isFinite(east) || !Number.isFinite(north))
  ) return "unavailable";
  const { distance, east, north } = project(building, reading);
  const { accuracy } = reading;
  if (distance + accuracy < labRadius - epsilon) return "inside";
  if (distance - accuracy <= labRadius + epsilon)
    return distance > labRadius + epsilon ? "uncertainFar" : "uncertainNear";

  let inside = false;
  for (let i = 0; i < campus.length; i++) {
    const a = campus[i];
    const b = campus[(i + 1) % campus.length];
    const dx = b.east - a.east;
    const dy = b.north - a.north;
    const lengthSquared = dx * dx + dy * dy;
    if (!lengthSquared) continue;

    // Clamp to the segment so a nearby extension of an edge cannot trigger a warning.
    const projection = ((east - a.east) * dx + (north - a.north) * dy) / lengthSquared;
    const t = Math.max(0, Math.min(1, projection));
    if (Math.hypot(east - a.east - t * dx, north - a.north - t * dy) <= accuracy + epsilon)
      return "uncertainCampus";

    // Each crossing of the ray pointing east toggles polygon membership.
    if ((a.north > north) !== (b.north > north) && east < a.east + ((north - a.north) * dx) / dy)
      inside = !inside;
  }
  return inside ? "campusFar" : "outside";
}
