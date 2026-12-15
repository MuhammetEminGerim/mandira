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
    return NextResponse.json({ sale: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Satış kaydı oluşturulamadı.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
