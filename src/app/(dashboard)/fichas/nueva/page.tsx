import { prisma } from "@/lib/prisma"
import { NuevaMascotaForm } from "./NuevaMascotaForm"
import { requirePermisoPagina } from "@/lib/permisos-server"

export default async function NuevaMascotaPage({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string }>
}) {
  const { ctx } = await requirePermisoPagina("fichas", "editar")
  const { negocioId, tipoNegocio } = ctx
  const { clienteId } = await searchParams

  const clientes = await prisma.cliente.findMany({
    where: { negocioId },
    orderBy: { nombre: "asc" },
    select: { id: true, nombre: true },
  })

  const defaultClienteId =
    clienteId && clientes.some((c) => c.id === clienteId) ? clienteId : undefined

  return (
    <NuevaMascotaForm
      clientes={clientes}
      defaultClienteId={defaultClienteId}
      tipoNegocio={tipoNegocio || "veterinaria"}
    />
  )
}