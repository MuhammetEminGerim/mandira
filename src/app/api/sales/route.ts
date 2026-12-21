import { recordActivity, paymentEvent } from "@/lib/panel-activity";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { createSale, getAdminSnapshot } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const snapshot = await getAdminSnapshot();
    return NextResponse.json({ sales: snapshot.sales });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Satışlar alınamadı.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const created = await createSale({
      ...body,
      created_by_name: auth.session.display_name,
    });
    await recordActivity(auth.session.display_name, created.sale_type === "hisse" ? "Hisse satışı" : "Tam kurban satışı", created.customer.full_name + " · " + created.sale_code, created.id);
    if (body.new_customer) await recordActivity(auth.session.display_name, "Müşteri eklendi", created.customer.full_name, created.customer.id);
    if (body.deposit_amount > 0 && created.payments[0]) {
      const entry = paymentEvent(created, created.payments[0]);
      await recordActivity(auth.session.display_name, entry.title, entry.detail, entry.id);
    }
    return NextResponse.json({ sale: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Satış kaydı oluşturulamadı.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
