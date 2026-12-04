import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { requirePermisoPagina } from "@/lib/permisos-server"
import { EditarUsuarioForm } from "./EditarUsuarioForm"

export default async function EditarUsuarioPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { ctx } = await requirePermisoPagina("usuarios", "editar")
  const { negocioId, tipoNegocio } = ctx

  const { id } = await params
  const usuario = await prisma.usuario.findFirst({
    where: { id, negocioId },
    include: { empleado: { select: { cargo: true } } },
  })
  if (!usuario) notFound()

  return (
    <EditarUsuarioForm
      usuario={usuario}
      cargo={usuario.empleado?.cargo ?? ""}
      tipoNegocio={tipoNegocio}
    />
  )
}