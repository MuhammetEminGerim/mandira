import { NextResponse } from "next/server";
import { getAdminSnapshot, updateSettings } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await getAdminSnapshot();
    return NextResponse.json({
      settings: snapshot.settings,
      meta: snapshot.meta,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ayarlar alınamadı.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const settings = await updateSettings(body);
    return NextResponse.json({ settings });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Ayarlar güncellenemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
