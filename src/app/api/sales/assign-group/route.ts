import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { assignShareSales } from "@/lib/data-service";

export const dynamic = "force-dynamic";

// Bir müşterinin birden fazla hisse satışını tek seferde hayvana atar
// ({ sale_ids, animal_id }) veya atamayı topluca kaldırır ({ sale_ids, animal_id: null })
export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await request.json()) as {
      sale_ids?: unknown;
      animal_id?: string | null;
    };
    const saleIds = Array.isArray(body.sale_ids)
      ? body.sale_ids.filter((id): id is string => typeof id === "string")
      : [];
    const updated = await assignShareSales(saleIds, body.animal_id ?? null);
    return NextResponse.json({ sales: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Hisse ataması yapılamadı.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
