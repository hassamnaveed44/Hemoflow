import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import { DEFAULT_SEARCH_RADIUS_KM } from "@/lib/config/locations";
import { listVerifiedTargetFacilities } from "@/lib/services/request.service";

/**
 * GET /api/facilities — Lists verified facilities within radius sorted nearest-first (BR-03, BR-24).
 */
export async function GET(request: Request) {
  try {
    const actor = await requireApiActor();
    const { searchParams } = new URL(request.url);

    const radiusRaw = searchParams.get("radiusKm");
    const radiusParsed = radiusRaw ? Number.parseInt(radiusRaw, 10) : NaN;
    const radiusKm =
      Number.isFinite(radiusParsed) && radiusParsed >= 1 && radiusParsed <= 200
        ? radiusParsed
        : DEFAULT_SEARCH_RADIUS_KM;

    const latRaw = searchParams.get("lat");
    const lngRaw = searchParams.get("lng");
    const lat = latRaw !== null ? Number.parseFloat(latRaw) : NaN;
    const lng = lngRaw !== null ? Number.parseFloat(lngRaw) : NaN;

    const overrideCoords =
      Number.isFinite(lat) && Number.isFinite(lng)
        ? { latitude: lat, longitude: lng }
        : undefined;

    const facilities = await listVerifiedTargetFacilities(
      actor,
      radiusKm,
      overrideCoords
    );
    return NextResponse.json({ facilities, radiusKm });
  } catch (error) {
    return handleApiError(error);
  }
}
