import { NextResponse } from "next/server";
import { updateCustomer } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const updated = await updateCustomer(id, body);
    return NextResponse.json({ customer: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Müşteri güncellenemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
