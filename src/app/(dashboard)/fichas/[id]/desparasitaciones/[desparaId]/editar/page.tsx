import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { EditarDesparaForm } from "./EditarDesparaForm"
import { requirePermisoPagina } from "@/lib/permisos-server"

export default async function EditarDesparaPage({
  params,
}: {
  params: Promise<{ id: string; desparaId: string }>
}) {
  const { ctx } = await requirePermisoPagina("controles", "editar")
  const { id: fichaId, desparaId } = await params

  const despara = await prisma.controlPreventivo.findFirst({
    where: {
      id: desparaId,
      fichaId,
      ficha: { negocioId: ctx.negocioId },
    },
  })

  if (!despara) notFound()

  return <EditarDesparaForm despara={despara} mascotaId={fichaId} />
}