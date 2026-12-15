import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { deleteAnimal, updateAnimal } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const updated = await updateAnimal(id, body);
    return NextResponse.json({ animal: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Kurbanlık güncellenemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    await deleteAnimal(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Kurbanlık silinemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
