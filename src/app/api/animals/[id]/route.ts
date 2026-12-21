import { getAdminSnapshot } from "@/lib/data-service";
import { recordActivity } from "@/lib/panel-activity";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { deleteAnimal, updateAnimal } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const updated = await updateAnimal(id, body);
    const weighing = body.measured_on && body.live_weight_kg;
    await recordActivity(auth.session.display_name, weighing ? "Tartım eklendi" : "Hayvan düzenlendi",
      updated.ear_tag_no + (weighing ? " · " + body.live_weight_kg + " kg · " + body.measured_on.split("-").reverse().join(".") : ""), id);
    return NextResponse.json({ animal: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Kurbanlık güncellenemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const row = (await getAdminSnapshot()).animals.find(item => item.id === id);
    await deleteAnimal(id);
    await recordActivity(auth.session.display_name, "Hayvan silindi", row?.ear_tag_no ?? id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Kurbanlık silinemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
