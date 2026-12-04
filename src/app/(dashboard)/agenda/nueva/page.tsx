import { prisma } from "@/lib/prisma"
import { requirePermisoPagina } from "@/lib/permisos-server"
import { NuevaCitaForm } from "./NuevaCitaForm"

export default async function NuevaCitaPage({
  searchParams,
}: {
  searchParams: Promise<{ fecha?: string; fichaId?: string }>
}) {
  const { ctx } = await requirePermisoPagina("agenda", "editar")
  const { negocioId, tipoNegocio } = ctx
  const { fecha, fichaId } = await searchParams

  const [fichas, especialistas] = await Promise.all([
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

  return (
    <NuevaCitaForm
      fichas={fichas}
      especialistas={especialistas}
      defaultFecha={fecha}
      defaultFichaId={fichaId}
      tipoNegocio={tipoNegocio || "veterinaria"}
    />
  )
}