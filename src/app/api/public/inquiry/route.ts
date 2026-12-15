import { NextResponse } from "next/server";
import { inquireCustomerStatus } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? "";
    const result = await inquireCustomerStatus(q);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Sorgulama sırasında hata oluştu.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
