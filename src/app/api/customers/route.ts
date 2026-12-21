import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getAdminSnapshot } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const snapshot = await getAdminSnapshot();
    return NextResponse.json({ customers: snapshot.customers });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Müşteriler alınamadı.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  return NextResponse.json(
    {
      error:
        "Müşteri kaydı yalnızca satış kaydedilirken oluşturulur. Lütfen Satış İşlemleri ekranından yeni satış oluşturun.",
    },
    { status: 400 }
  );
}
