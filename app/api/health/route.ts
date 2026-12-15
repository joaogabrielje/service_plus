import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

// Verificação de saúde para monitoramento externo (UptimeRobot, Better Stack etc.).
// Responde 200 quando o site e o banco respondem; 503 quando o banco não responde.
export async function GET() {
  const started = Date.now()
  try {
    await prisma.$queryRaw`SELECT 1`
    return NextResponse.json(
      { status: "ok", database: "ok", latencyMs: Date.now() - started },
      { headers: { "Cache-Control": "no-store" } },
    )
  } catch (error) {
    console.error("Health check failed:", error instanceof Error ? error.message : error)
    return NextResponse.json(
      { status: "error", database: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    )
  }
}
