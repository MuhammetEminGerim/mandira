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
    const animal = data.sale.animal;
    return NextResponse.json({
      sale: {
        ...data.sale,
        animal: animal && {
          ear_tag_no: animal.ear_tag_no,
          species: animal.species,
          breed: animal.breed,
          sale_mode: animal.sale_mode,
          total_shares: animal.total_shares,
          live_weight_kg: animal.live_weight_kg,
          photo_url: animal.photo_url,
          slaughter_day: animal.slaughter_day,
          slaughter_order_no: animal.slaughter_order_no,
        },
      },
      settings: { ...data.settings, share_tiers: undefined },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Belge bilgileri alınamadı.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
