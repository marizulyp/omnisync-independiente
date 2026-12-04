import { prisma } from "@/lib/prisma"
import { NuevoRecordatorioForm } from "./NuevoRecordatorioForm"
import { requirePermisoPagina } from "@/lib/permisos-server"

export default async function NuevoRecordatorioPage() {
  const { ctx } = await requirePermisoPagina("recordatorios", "editar")
  const { negocioId } = ctx

  const clientes = await prisma.cliente.findMany({
    where: { negocioId },
    orderBy: { nombre: "asc" },
    include: {
      fichas: {
        where: { negocioId },
        select: { id: true, nombre: true },
      },
    },
  })

  return <NuevoRecordatorioForm clientes={clientes} />
}