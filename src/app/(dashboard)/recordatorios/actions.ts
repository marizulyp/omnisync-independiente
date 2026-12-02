"use server"

import { prisma } from "@/lib/prisma"
import { requirePermiso } from "@/lib/permisos-server"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { parseFechaLocal } from "@/lib/fechas"

export type ActionState = { error?: string }

export async function crearRecordatorio(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("recordatorios", "editar")
  const { negocioId, userId } = ctx

  const mensaje = (formData.get("mensaje") as string)?.trim()
  if (!mensaje) return { error: "El mensaje es obligatorio" }

  const fechaStr = (formData.get("fecha") as string)?.trim()
  if (!fechaStr) return { error: "La fecha es obligatoria" }

  const fecha = parseFechaLocal(fechaStr)
  if (isNaN(fecha.getTime())) return { error: "La fecha ingresada no es válida" }

  const clienteId = (formData.get("clienteId") as string)?.trim() || null
  const fichaIdRaw = (formData.get("fichaId") || formData.get("mascotaId")) as string
  const fichaId = fichaIdRaw?.trim() || null

  if (clienteId) {
    const cliente = await prisma.cliente.findFirst({
      where: { id: clienteId, negocioId },
      select: { id: true },
    })
    if (!cliente) return { error: "El cliente seleccionado no pertenece a tu negocio" }
  }

  if (fichaId) {
    const ficha = await prisma.ficha.findFirst({
      where: { id: fichaId, negocioId },
      select: { id: true },
    })
    if (!ficha) return { error: "El paciente / ficha seleccionada no pertenece a tu negocio" }
  }

  try {
    await prisma.recordatorio.create({
      data: {
        negocioId,
        mensaje,
        fecha,
        clienteId,
        fichaId,
        usuarioId: userId,
      },
    })
  } catch (error) {
    console.error("Error crearRecordatorio:", error)
    return { error: "Error al crear el recordatorio" }
  }

  revalidatePath("/recordatorios")
  redirect("/recordatorios?toast=created")
}

export async function completarRecordatorio(id: string, completado: boolean) {
  const { ctx } = await requirePermiso("recordatorios", "editar")
  await prisma.recordatorio.updateMany({
    where: { id, negocioId: ctx.negocioId },
    data: { completado: Boolean(completado) },
  })
  revalidatePath("/recordatorios")
}

export async function eliminarRecordatorio(id: string) {
  const { ctx } = await requirePermiso("recordatorios", "eliminar")
  await prisma.recordatorio.deleteMany({
    where: { id, negocioId: ctx.negocioId },
  })
  revalidatePath("/recordatorios")
  redirect("/recordatorios?toast=deleted")
}