import { recordActivity } from "@/lib/panel-activity";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getAdminSnapshot, updateSettings } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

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
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const settings = await updateSettings(body);
    await recordActivity(auth.session.display_name, "Ayarlar güncellendi", settings.business_name);
    return NextResponse.json({ settings });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Ayarlar güncellenemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
