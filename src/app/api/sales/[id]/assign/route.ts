import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { assignShareSale } from "@/lib/data-service";

export const dynamic = "force-dynamic";

// Hisse satışını hayvana atar ({ animal_id }) veya atamayı kaldırır ({ animal_id: null })
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const body = (await request.json()) as { animal_id?: string | null };
    const updated = await assignShareSale(id, body.animal_id ?? null);
    return NextResponse.json({ sale: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Hisse ataması yapılamadı.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
