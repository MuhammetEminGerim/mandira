import { recordActivity } from "@/lib/panel-activity";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { createAnimal, getAdminSnapshot } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const snapshot = await getAdminSnapshot();
    return NextResponse.json({ animals: snapshot.animals });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Kurbanlıklar alınamadı.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const created = await createAnimal(body);
    await recordActivity(auth.session.display_name, "Hayvan eklendi", created.ear_tag_no, created.id);
    return NextResponse.json({ animal: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Kurbanlık kaydedilemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
