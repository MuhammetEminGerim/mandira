import { recordActivity, paymentEvent } from "@/lib/panel-activity";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { addPayment } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const updated = await addPayment(id, {
      ...body,
      received_by: auth.session.display_name,
    });
    const entry = updated.payments[0] && paymentEvent(updated, updated.payments[0]);
    if (entry) await recordActivity(auth.session.display_name, entry.title, entry.detail, entry.id);
    return NextResponse.json({ sale: updated }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Tahsilat eklenemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
