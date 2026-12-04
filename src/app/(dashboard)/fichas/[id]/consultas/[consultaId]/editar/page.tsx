import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { EditarConsultaForm } from "./EditarConsultaForm"
import { requirePermisoPagina } from "@/lib/permisos-server"

export default async function EditarConsultaPage({
  params,
}: {
  params: Promise<{ id: string; consultaId: string }>
}) {
  const { ctx } = await requirePermisoPagina("atenciones", "editar")
  const { id: fichaId, consultaId } = await params

  const consulta = await prisma.atencion.findFirst({
    where: {
      id: consultaId,
      fichaId,
      ficha: { negocioId: ctx.negocioId },
    },
  })
  if (!consulta) notFound()

  return <EditarConsultaForm consulta={consulta as any} mascotaId={fichaId} />
}