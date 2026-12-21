import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { changePayment } from "@/lib/data-service";

async function correct(request: Request, context: { params: Promise<{ id: string; paymentId: string }> }) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;
  try {
    const { id, paymentId } = await context.params;
    const body = await request.json();
    if (request.method === "DELETE") body.amount = null;
    else if (body.amount == null) throw new Error("Tutar girin.");
    const sale = await changePayment(id, paymentId, body, auth.session.display_name);
    return NextResponse.json({ sale });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "İşlem başarısız." }, { status: 400 });
  }
}

export { correct as PATCH, correct as DELETE };
