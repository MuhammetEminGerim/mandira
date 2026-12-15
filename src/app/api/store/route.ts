import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getAdminSnapshot } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const snapshot = await getAdminSnapshot();
    return NextResponse.json(snapshot);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Veriler yüklenirken hata oluştu.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
