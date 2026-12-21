import { recordActivity } from "@/lib/panel-activity";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { consolidateShareSales } from "@/lib/data-service";

export const dynamic = "force-dynamic";

// Aynı müşterinin aynı hisse tipindeki ve aynı atama durumundaki
// tekrarlı hisse satış kayıtlarını tek kayıtta birleştirir.
export async function POST() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const result = await consolidateShareSales();
    await recordActivity(auth.session.display_name, "Hisseler birleştirildi", result.mergedGroups + " grup");
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Hisse kayıtları birleştirilemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
