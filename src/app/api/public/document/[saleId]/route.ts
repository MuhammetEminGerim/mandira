import { NextResponse } from "next/server";
import { getSaleById } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ saleId: string }> }
) {
  try {
    const { saleId } = await context.params;
    const data = await getSaleById(saleId);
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
