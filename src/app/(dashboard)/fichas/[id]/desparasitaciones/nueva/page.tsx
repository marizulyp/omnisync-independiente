import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { NuevaDesparaForm } from "./NuevaDesparaForm"
import { requirePermisoPagina } from "@/lib/permisos-server"

export default async function NuevaDesparaPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { ctx } = await requirePermisoPagina("controles", "editar")
  const { id: fichaId } = await params

  const ficha = await prisma.ficha.findFirst({
    where: { id: fichaId, negocioId: ctx.negocioId },
    select: { id: true, nombre: true },
  })

  if (!ficha) notFound()

  return <NuevaDesparaForm mascotaId={ficha.id} mascotaNombre={ficha.nombre} />
}