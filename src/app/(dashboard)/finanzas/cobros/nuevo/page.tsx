import { prisma } from "@/lib/prisma"
import { NuevoCobroForm } from "./NuevoCobroForm"
import { requirePermisoPagina } from "@/lib/permisos-server"

export default async function NuevoCobroPage() {
  const { ctx } = await requirePermisoPagina("cobros", "editar")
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

  return <NuevoCobroForm clientes={clientes} />
}