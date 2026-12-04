import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { requirePermisoPagina } from "@/lib/permisos-server"
import { EditarEmpleadoForm } from "./EditarEmpleadoForm"

export default async function EditarEmpleadoPage({
  params,
}: {
  params: Promise<{ usuarioId: string }>
}) {
  const { ctx } = await requirePermisoPagina("usuarios", "editar")
  const { negocioId } = ctx

  const { usuarioId } = await params
  const usuario = await prisma.usuario.findFirst({
    where: { id: usuarioId, negocioId },
    include: { empleado: true },
  })
  if (!usuario) notFound()

  return <EditarEmpleadoForm usuario={usuario} empleado={usuario.empleado} />
}