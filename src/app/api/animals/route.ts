import { NextResponse } from "next/server";
import { createAnimal, getAdminSnapshot } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await getAdminSnapshot();
    return NextResponse.json({ animals: snapshot.animals });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Kurbanlıklar alınamadı.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const created = await createAnimal(body);
    return NextResponse.json({ animal: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Kurbanlık kaydedilemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
