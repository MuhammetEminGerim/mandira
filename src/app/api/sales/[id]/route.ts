import { getAdminSnapshot } from "@/lib/data-service";
import { recordActivity } from "@/lib/panel-activity";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { deleteSale, getSaleById, updateSale } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const data = await getSaleById(id);
    if (!data.sale) {
      return NextResponse.json(
        { error: "Satış belgesi bulunamadı." },
        { status: 404 }
      );
    }
    return NextResponse.json(data);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Belge bilgileri alınamadı.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const updated = await updateSale(id, body);
    await recordActivity(auth.session.display_name, updated.sale_status === "iptal" ? "Satış iptal edildi" : "Satış düzenlendi", updated.customer.full_name + " · " + updated.sale_code);
    return NextResponse.json({ sale: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Satış güncellenemedi.";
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
    const row = (await getAdminSnapshot()).sales.find(item => item.id === id);
    await deleteSale(id);
    await recordActivity(auth.session.display_name, "Satış silindi", row?.sale_code ?? id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Satış silinemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
