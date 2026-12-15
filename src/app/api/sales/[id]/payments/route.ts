import { NextResponse } from "next/server";
import { getPanelSessionUser } from "@/lib/auth";
import { addPayment } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const user = await getPanelSessionUser();
    const updated = await addPayment(id, {
      ...body,
      received_by: user?.display_name ?? body.received_by,
    });
    return NextResponse.json({ sale: updated }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Tahsilat eklenemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
