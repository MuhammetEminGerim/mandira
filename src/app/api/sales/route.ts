import { NextResponse } from "next/server";
import { getPanelSessionUser } from "@/lib/auth";
import { createSale, getAdminSnapshot } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await getAdminSnapshot();
    return NextResponse.json({ sales: snapshot.sales });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Satışlar alınamadı.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const user = await getPanelSessionUser();
    const created = await createSale({
      ...body,
      created_by_name: user?.display_name ?? body.created_by_name,
    });
    return NextResponse.json({ sale: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Satış kaydı oluşturulamadı.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
