import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sql = getSql();
    const rows = await sql`SELECT id, ad FROM ilceler WHERE aktif = TRUE ORDER BY ad ASC`;
    return NextResponse.json({ ilceler: rows });
  } catch (err) {
    console.error("ilceler GET error:", err);
    return NextResponse.json({ error: "İlçeler alınamadı." }, { status: 500 });
  }
}
