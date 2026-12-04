import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { EditarMascotaForm } from "./EditarMascotaForm"
import { requirePermisoPagina } from "@/lib/permisos-server"

export default async function EditarMascotaPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { ctx } = await requirePermisoPagina("fichas", "editar")
  const { negocioId } = ctx
  const { id } = await params

  const [ficha, clientes] = await Promise.all([
    prisma.ficha.findFirst({ where: { id, negocioId } }),
    prisma.cliente.findMany({
      where: { negocioId },
      orderBy: { nombre: "asc" },
      select: { id: true, nombre: true },
    }),
  ])

  if (!ficha) notFound()

  return <EditarMascotaForm ficha={ficha} clientes={clientes} />
}