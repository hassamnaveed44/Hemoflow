"use client";

import { useState } from "react";
import { Compass, LocateFixed, MapPin } from "lucide-react";
import { LOCATION_PRESETS } from "@/lib/config/locations";

export interface LocationValue {
  city: string;
  address: string;
  latitude: string;
  longitude: string;
}

export function LocationPicker({
  value,
  onChange,
  required = true,
  addressPlaceholder = "Street / Sector / Road",
}: {
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  required?: boolean;
  addressPlaceholder?: string;
}) {
  const [selectedPreset, setSelectedPreset] = useState("");
  const [showCoords, setShowCoords] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  function handlePresetChange(presetId: string) {
    setSelectedPreset(presetId);
    setGpsStatus(null);
    const preset = LOCATION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChange({
      ...value,
      city: preset.city,
      latitude: String(preset.latitude),
      longitude: String(preset.longitude),
    });
  }

  function handleUseGps() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("Browser GPS unavailable; pick an area preset or enter coordinates.");
      setShowCoords(true);
      return;
    }

    setGpsStatus("Detecting location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSelectedPreset("");
        onChange({
          ...value,
          latitude: pos.coords.latitude.toFixed(5),
          longitude: pos.coords.longitude.toFixed(5),
        });
        setGpsStatus("GPS coordinates captured.");
        setShowCoords(true);
      },
      () => {
        setGpsStatus("Location permission denied; pick an area preset or enter coordinates.");
        setShowCoords(true);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  return (
    <div className="space-y-3.5 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
          <MapPin className="h-3.5 w-3.5 text-rose-700" />
          Location for Nearby Distance Matching
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUseGps}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
          >
            <LocateFixed className="h-3 w-3 text-teal-700" />
            Use Current GPS
          </button>
          <button
            type="button"
            onClick={() => setShowCoords((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
          >
            <Compass className="h-3 w-3" />
            {showCoords ? "Hide Lat/Lng" : "Manual Lat/Lng"}
          </button>
        </div>
      </div>

      {gpsStatus ? (
        <p className="text-[11px] text-teal-800">{gpsStatus}</p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label
            htmlFor="loc-preset"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Area / City Preset (Auto-fills coordinates)
          </label>
          <select
            id="loc-preset"
            value={selectedPreset}
            onChange={(e) => handlePresetChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          >
            <option value="">Select city / area preset...</option>
            {LOCATION_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="loc-city"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            City {required ? "" : "(Optional)"}
          </label>
          <input
            id="loc-city"
            type="text"
            required={required}
            value={value.city}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
            placeholder="e.g., Gujrat"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label
            htmlFor="loc-address"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Address / Area {required ? "" : "(Optional)"}
          </label>
          <input
            id="loc-address"
            type="text"
            required={required}
            value={value.address}
            onChange={(e) => onChange({ ...value, address: e.target.value })}
            placeholder={addressPlaceholder}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
        </div>

        {showCoords || (!value.latitude && !value.longitude) ? (
          <>
            <div>
              <label
                htmlFor="loc-lat"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Latitude {required ? "" : "(Optional)"}
              </label>
              <input
                id="loc-lat"
                type="number"
                step="any"
                min={-90}
                max={90}
                required={required}
                value={value.latitude}
                onChange={(e) =>
                  onChange({ ...value, latitude: e.target.value })
                }
                placeholder="e.g., 32.5731"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="loc-lng"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Longitude {required ? "" : "(Optional)"}
              </label>
              <input
                id="loc-lng"
                type="number"
                step="any"
                min={-180}
                max={180}
                required={required}
                value={value.longitude}
                onChange={(e) =>
                  onChange({ ...value, longitude: e.target.value })
                }
                placeholder="e.g., 74.0750"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900"
              />
            </div>
          </>
        ) : (
          <p className="sm:col-span-2 text-[11px] font-mono text-teal-800">
            Coordinates set: {Number(value.latitude).toFixed(4)},{" "}
            {Number(value.longitude).toFixed(4)}
          </p>
        )}
      </div>
    </div>
  );
}
