import { getAdminSnapshot } from "@/lib/data-service";
import { recordActivity } from "@/lib/panel-activity";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { deleteCustomer, updateCustomer } from "@/lib/data-service";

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
    const updated = await updateCustomer(id, body);
    await recordActivity(auth.session.display_name, "Müşteri düzenlendi", updated.full_name);
    return NextResponse.json({ customer: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Müşteri güncellenemedi.";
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
    const row = (await getAdminSnapshot()).customers.find(item => item.id === id);
    await deleteCustomer(id);
    await recordActivity(auth.session.display_name, "Müşteri silindi", row?.full_name ?? id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Müşteri silinemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
