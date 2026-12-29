export interface LocationPreset {
  id: string;
  label: string;
  city: string;
  latitude: number;
  longitude: number;
}

/**
 * Curated area/city presets with coordinates so users can select a location
 * in one click without needing a map widget.
 */
export const LOCATION_PRESETS: readonly LocationPreset[] = [
  { id: "gujrat-center", label: "Gujrat — City Center / Bhimber Rd", city: "Gujrat", latitude: 32.5731, longitude: 74.075 },
  { id: "gujrat-model-town", label: "Gujrat — Model Town", city: "Gujrat", latitude: 32.578, longitude: 74.071 },
  { id: "gujrat-circular", label: "Gujrat — Circular Road", city: "Gujrat", latitude: 32.5812, longitude: 74.0825 },
  { id: "gujrat-gt-road", label: "Gujrat — GT Road", city: "Gujrat", latitude: 32.565, longitude: 74.069 },
  { id: "lalamusa", label: "Lalamusa", city: "Lalamusa", latitude: 32.7006, longitude: 73.9569 },
  { id: "kharian", label: "Kharian", city: "Kharian", latitude: 32.811, longitude: 73.865 },
  { id: "wazirabad", label: "Wazirabad", city: "Wazirabad", latitude: 32.4432, longitude: 74.12 },
  { id: "mandi-bahauddin", label: "Mandi Bahauddin", city: "Mandi Bahauddin", latitude: 32.5861, longitude: 73.4917 },
  { id: "gujranwala", label: "Gujranwala", city: "Gujranwala", latitude: 32.1877, longitude: 74.1945 },
  { id: "sialkot", label: "Sialkot", city: "Sialkot", latitude: 32.4945, longitude: 74.5229 },
  { id: "lahore", label: "Lahore", city: "Lahore", latitude: 31.5204, longitude: 74.3587 },
  { id: "islamabad", label: "Islamabad", city: "Islamabad", latitude: 33.6844, longitude: 73.0479 },
  { id: "rawalpindi", label: "Rawalpindi", city: "Rawalpindi", latitude: 33.5651, longitude: 73.0169 },
  { id: "faisalabad", label: "Faisalabad", city: "Faisalabad", latitude: 31.4504, longitude: 73.135 },
  { id: "multan", label: "Multan", city: "Multan", latitude: 30.1575, longitude: 71.5249 },
  { id: "karachi", label: "Karachi", city: "Karachi", latitude: 24.8607, longitude: 67.0011 },
  { id: "peshawar", label: "Peshawar", city: "Peshawar", latitude: 34.0151, longitude: 71.5249 },
] as const;

export const SEARCH_RADIUS_OPTIONS = [10, 25, 50, 100] as const;
export const DEFAULT_SEARCH_RADIUS_KM = 50;

/**
 * Calculates great-circle distance in kilometers using the Haversine formula.
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Finds the closest preset by city name (used as fallback when older accounts lack lat/lng).
 */
export function findPresetByCity(city?: string | null): LocationPreset | null {
  if (!city) return null;
  const normalized = city.trim().toLowerCase();
  return (
    LOCATION_PRESETS.find((p) => p.city.toLowerCase() === normalized) ?? null
  );
}
