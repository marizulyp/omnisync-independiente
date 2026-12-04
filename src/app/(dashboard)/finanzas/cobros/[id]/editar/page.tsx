import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { EditarCobroForm } from "./EditarCobroForm"
import { requirePermisoPagina } from "@/lib/permisos-server"

export default async function EditarCobroPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { ctx } = await requirePermisoPagina("cobros", "editar")
  const { negocioId } = ctx
  const { id } = await params

  const [cobro, clientes] = await Promise.all([
    prisma.cobro.findFirst({ where: { id, negocioId } }),
    prisma.cliente.findMany({
      where: { negocioId },
      orderBy: { nombre: "asc" },
      include: {
        fichas: {
          where: { negocioId },
          select: { id: true, nombre: true },
        },
      },
    }),
  ])

  if (!cobro) notFound()

  return <EditarCobroForm cobro={cobro} clientes={clientes} />
}