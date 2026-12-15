import { NextResponse } from "next/server";
import { createCustomer, getAdminSnapshot } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await getAdminSnapshot();
    return NextResponse.json({ customers: snapshot.customers });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Müşteriler alınamadı.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const created = await createCustomer(body);
    return NextResponse.json({ customer: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Müşteri kaydedilemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
