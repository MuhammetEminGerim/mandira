import { NextResponse } from "next/server";
import { getPublicOverview } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const overview = await getPublicOverview();
    return NextResponse.json(overview);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Genel bilgiler alınamadı.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
