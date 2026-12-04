import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { EditarVacunaForm } from "./EditarVacunaForm"
import { requirePermisoPagina } from "@/lib/permisos-server"

export default async function EditarVacunaPage({
  params,
}: {
  params: Promise<{ id: string; vacunaId: string }>
}) {
  const { ctx } = await requirePermisoPagina("controles", "editar")
  const { id: fichaId, vacunaId } = await params

  const vacuna = await prisma.controlPreventivo.findFirst({
    where: {
      id: vacunaId,
      fichaId,
      ficha: { negocioId: ctx.negocioId },
    },
  })

  if (!vacuna) notFound()

  return <EditarVacunaForm vacuna={vacuna} mascotaId={fichaId} />
}