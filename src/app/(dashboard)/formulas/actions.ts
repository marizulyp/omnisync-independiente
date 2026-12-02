"use server"

import { prisma } from "@/lib/prisma"
import { requirePermiso } from "@/lib/permisos-server"
import { registrarActividad } from "@/lib/auditoria"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"

export type ActionState = { error?: string }

type ItemInput = { item?: string; medicamento?: string; instrucciones?: string }

export async function crearFormula(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("recomendaciones", "editar")
  const { negocioId } = ctx

  const fichaIdRaw = formData.get("fichaId") || formData.get("mascotaId")
  const fichaId = typeof fichaIdRaw === "string" ? fichaIdRaw.trim() : ""

  const especialistaIdRaw = formData.get("especialistaId") || formData.get("veterinarioId")
  const especialistaId =
    typeof especialistaIdRaw === "string" && especialistaIdRaw.trim()
      ? especialistaIdRaw.trim()
      : null

  const itemsJson = formData.get("itemsJson")

  if (!fichaId) return { error: "Selecciona un paciente / ficha" }

  // Aislamiento multi-tenant: validar que la ficha pertenezca al negocio
  const ficha = await prisma.ficha.findFirst({
    where: { id: fichaId, negocioId },
    select: { id: true, nombre: true },
  })
  if (!ficha) return { error: "Paciente / ficha no encontrada en tu negocio" }

  // Validar que el especialista pertenezca al mismo negocio
  if (especialistaId) {
    const especialista = await prisma.usuario.findFirst({
      where: { id: especialistaId, negocioId },
      select: { id: true },
    })
    if (!especialista) return { error: "El especialista seleccionado no pertenece a tu negocio" }
  }

  let items: ItemInput[] = []
  try {
    const parsed = JSON.parse(typeof itemsJson === "string" ? itemsJson : "[]")
    if (!Array.isArray(parsed)) {
      return { error: "Formato inválido en los medicamentos" }
    }
    items = parsed
  } catch {
    return { error: "Error en los medicamentos" }
  }

  const itemsValidos = items
    .map((i) => ({
      item: (typeof i?.item === "string" ? i.item : typeof i?.medicamento === "string" ? i.medicamento : "").trim(),
      instrucciones: (typeof i?.instrucciones === "string" ? i.instrucciones : "").trim(),
    }))
    .filter((i) => i.item.length > 0)
    .slice(0, 50)

  if (itemsValidos.length === 0) {
    return { error: "Agrega al menos una recomendación o medicamento" }
  }

  let recomendacionId: string
  try {
    const recomendacion = await prisma.$transaction(async (tx) => {
      const nueva = await tx.recomendacion.create({
        data: { fichaId: ficha.id, especialistaId },
      })

      await tx.recomendacionItem.createMany({
        data: itemsValidos.map((itm, i) => ({
          recomendacionId: nueva.id,
          orden: i,
          item: itm.item,
          instrucciones: itm.instrucciones,
        })),
      })

      return nueva
    })

    recomendacionId = recomendacion.id
  } catch (error) {
    console.error("Error al crear recomendación:", error)
    return { error: "Error al guardar la fórmula médica" }
  }

  await registrarActividad({
    accion: "Crear",
    modulo: "Fórmulas",
    entidad: ficha.nombre,
    detalle: `${itemsValidos.length} ítem(s)`,
    negocioId,
  })

  revalidatePath("/formulas")
  redirect(`/formulas/${recomendacionId}`)
}

export async function eliminarFormula(id: string) {
  const { ctx } = await requirePermiso("recomendaciones", "eliminar")
  const { negocioId } = ctx

  const recomendacion = await prisma.recomendacion.findFirst({
    where: { id, ficha: { negocioId } },
    select: { id: true, ficha: { select: { nombre: true } } },
  })
  if (!recomendacion) redirect("/formulas")

  await prisma.recomendacion.deleteMany({
    where: { id: recomendacion.id, ficha: { negocioId } },
  })

  await registrarActividad({
    accion: "Eliminar",
    modulo: "Fórmulas",
    entidad: recomendacion.ficha.nombre,
    negocioId,
  })

  revalidatePath("/formulas")
  redirect("/formulas")
}