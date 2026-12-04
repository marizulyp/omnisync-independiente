import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { requirePermisoPagina } from "@/lib/permisos-server"
import { EditarCitaForm } from "./EditarCitaForm"

export default async function EditarCitaPage({
  params,
}: {
  params: Promise<{ citaId: string }>
}) {
  const { ctx } = await requirePermisoPagina("agenda", "editar")
  const { negocioId, tipoNegocio } = ctx
  const { citaId } = await params

  const [cita, fichas, especialistas] = await Promise.all([
    prisma.cita.findFirst({ where: { id: citaId, negocioId } }),
    prisma.ficha.findMany({
      where: { negocioId },
      orderBy: { nombre: "asc" },
      include: { cliente: { select: { nombre: true } } },
    }),
    prisma.usuario.findMany({
      where: { negocioId, rol: "especialista", activo: true },
      orderBy: { nombre: "asc" },
      select: { id: true, nombre: true },
    }),
  ])

  if (!cita) notFound()

  return (
    <EditarCitaForm
      cita={cita}
      fichas={fichas}
      especialistas={especialistas}
      tipoNegocio={tipoNegocio || "veterinaria"}
    />
  )
}