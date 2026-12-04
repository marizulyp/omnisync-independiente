import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { NuevaConsultaForm } from "./NuevaConsultaForm"
import { requirePermisoPagina } from "@/lib/permisos-server"

export default async function NuevaConsultaPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { ctx } = await requirePermisoPagina("atenciones", "editar")
  const { id: fichaId } = await params

  const ficha = await prisma.ficha.findFirst({
    where: { id: fichaId, negocioId: ctx.negocioId },
    include: { cliente: { select: { nombre: true } } },
  })

  if (!ficha) notFound()

  return <NuevaConsultaForm mascotaId={ficha.id} mascotaNombre={ficha.nombre} />
}