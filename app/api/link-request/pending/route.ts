import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/authz"

// Solicitações pendentes das empresas que quem chama administra.
export async function GET() {
  const auth = await requireAuth({ org: true, roles: ["ADMIN", "OWNER"] })
  if (!auth.ok) return auth.response
  const { ctx } = auth

  const requests = await prisma.organizationLinkRequest.findMany({
    where: {
      status: "PENDING",
      ...(ctx.role === "OWNER" ? {} : { orgId: ctx.orgId! }),
    },
    select: {
      id: true,
      status: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true } },
      organization: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "asc" },
  })
  return NextResponse.json({ requests })
}
