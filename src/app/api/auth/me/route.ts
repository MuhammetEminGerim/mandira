import { NextResponse } from "next/server";
import { getPanelSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getPanelSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Panel oturumu bulunamadı." },
      { status: 401 }
    );
  }
  return NextResponse.json({ user });
}
