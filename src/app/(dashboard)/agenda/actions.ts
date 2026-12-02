"use server"

import { prisma } from "@/lib/prisma"
import { requirePermiso } from "@/lib/permisos-server"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import type { EstadoCita } from "@/generated/prisma/client"
import { registrarActividad } from "@/lib/auditoria"

export type ActionState = { error?: string }

const ESTADOS_VALIDOS: EstadoCita[] = ["pendiente", "confirmada", "cancelada", "atendida"]
const FECHA_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/
const HORA_REGEX = /^\d{2}:\d{2}$/

function combinarFechaHora(fecha: string, hora: string): Date | null {
  if (!FECHA_ISO_REGEX.test(fecha)) return null
  const horaLimpia = HORA_REGEX.test(hora) ? hora : "00:00"
  const d = new Date(`${fecha}T${horaLimpia}`)
  return isNaN(d.getTime()) ? null : d
}

function fechaParaUrl(fecha: string): string {
  return FECHA_ISO_REGEX.test(fecha) ? fecha : ""
}

export async function crearCita(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("agenda", "editar")
  const { negocioId } = ctx

  const fichaId = (formData.get("fichaId") as string)?.trim()
  const motivo = (formData.get("motivo") as string)?.trim()
  const fecha = (formData.get("fecha") as string)?.trim()
  const hora = (formData.get("hora") as string)?.trim() || "00:00"

  if (!fichaId) return { error: "Debes seleccionar un registro" }
  if (!motivo || motivo.length > 300) return { error: "El motivo es obligatorio" }
  if (!fecha) return { error: "La fecha es obligatoria" }

  const fechaHora = combinarFechaHora(fecha, hora)
  if (!fechaHora) return { error: "La fecha u hora ingresada no es válida" }

  const especialistaId = (formData.get("especialistaId") as string)?.trim() || null
  const tipo = (formData.get("tipo") as string)?.trim().slice(0, 60) || "otro"

  try {
    const ficha = await prisma.ficha.findFirst({
      where: { id: fichaId, negocioId },
      select: { id: true, nombre: true },
    })
    if (!ficha) return { error: "Registro inválido o sin acceso" }

    if (especialistaId) {
      const especialista = await prisma.usuario.findFirst({
        where: { id: especialistaId, negocioId },
        select: { id: true },
      })
      if (!especialista) return { error: "El especialista seleccionado no pertenece a tu negocio" }
    }

    await prisma.cita.create({
      data: {
        negocioId,
        fichaId: ficha.id,
        especialistaId,
        motivo,
        tipo,
        fecha: fechaHora,
        notas: (formData.get("notas") as string)?.trim().slice(0, 1000) || null,
      },
    })

    await registrarActividad({
      accion: "Crear",
      modulo: "Agenda",
      entidad: ficha.nombre,
      detalle: motivo,
      negocioId,
    })
  } catch (error) {
    console.error("Error crearCita:", error)
    return { error: "Error al crear la cita" }
  }

  revalidatePath("/agenda")
  redirect(`/agenda?fecha=${fechaParaUrl(fecha)}&toast=created`)
}

export async function actualizarCita(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("agenda", "editar")
  const { negocioId } = ctx

  const id = (formData.get("id") as string)?.trim()
  const fichaId = (formData.get("fichaId") as string)?.trim()
  const motivo = (formData.get("motivo") as string)?.trim()
  const fecha = (formData.get("fecha") as string)?.trim()
  const hora = (formData.get("hora") as string)?.trim() || "00:00"

  if (!id) return { error: "Cita inválida" }
  if (!fichaId) return { error: "Debes seleccionar un registro" }
  if (!motivo || motivo.length > 300) return { error: "El motivo es obligatorio" }
  if (!fecha) return { error: "La fecha es obligatoria" }

  const fechaHora = combinarFechaHora(fecha, hora)
  if (!fechaHora) return { error: "La fecha u hora ingresada no es válida" }

  const especialistaId = (formData.get("especialistaId") as string)?.trim() || null
  const tipo = (formData.get("tipo") as string)?.trim().slice(0, 60) || "otro"

  try {
    // Validar cita, ficha y especialista contra el mismo negocio
    const [citaExistente, ficha] = await Promise.all([
      prisma.cita.findFirst({ where: { id, negocioId }, select: { id: true } }),
      prisma.ficha.findFirst({ where: { id: fichaId, negocioId }, select: { id: true, nombre: true } }),
    ])

    if (!citaExistente) return { error: "Acceso denegado o cita no encontrada" }
    if (!ficha) return { error: "El registro seleccionado no pertenece a tu negocio" }

    if (especialistaId) {
      const especialista = await prisma.usuario.findFirst({
        where: { id: especialistaId, negocioId },
        select: { id: true },
      })
      if (!especialista) return { error: "El especialista seleccionado no pertenece a tu negocio" }
    }

    await prisma.cita.updateMany({
      where: { id: citaExistente.id, negocioId },
      data: {
        fichaId: ficha.id,
        especialistaId,
        motivo,
        tipo,
        fecha: fechaHora,
        notas: (formData.get("notas") as string)?.trim().slice(0, 1000) || null,
      },
    })

    await registrarActividad({
      accion: "Editar",
      modulo: "Agenda",
      entidad: ficha.nombre,
      detalle: motivo,
      negocioId,
    })
  } catch (error) {
    console.error("Error actualizarCita:", error)
    return { error: "Error al actualizar la cita" }
  }

  revalidatePath("/agenda")
  redirect(`/agenda?fecha=${fechaParaUrl(fecha)}&toast=updated`)
}

export async function cambiarEstadoCita(id: string, estado: EstadoCita, fecha: string) {
  const { ctx } = await requirePermiso("agenda", "editar")
  const { negocioId } = ctx
  const fechaSegura = fechaParaUrl(fecha)

  if (!ESTADOS_VALIDOS.includes(estado)) {
    redirect(`/agenda?fecha=${fechaSegura}&error=denegado`)
  }

  const cita = await prisma.cita.findFirst({
    where: { id, negocioId },
    select: { id: true, motivo: true, ficha: { select: { nombre: true } } },
  })
  if (!cita) redirect(`/agenda?fecha=${fechaSegura}&error=denegado`)

  await prisma.cita.updateMany({
    where: { id: cita.id, negocioId },
    data: { estado },
  })

  await registrarActividad({
    accion: "Editar",
    modulo: "Agenda",
    entidad: cita.ficha?.nombre ?? id,
    detalle: `Estado → ${estado}`,
    negocioId,
  })

  revalidatePath("/agenda")
  redirect(`/agenda?fecha=${fechaSegura}&toast=updated`)
}

export async function eliminarCita(id: string, fecha: string) {
  const { ctx } = await requirePermiso("agenda", "eliminar")
  const { negocioId } = ctx
  const fechaSegura = fechaParaUrl(fecha)

  const cita = await prisma.cita.findFirst({
    where: { id, negocioId },
    select: { id: true, motivo: true, ficha: { select: { nombre: true } } },
  })
  if (!cita) redirect(`/agenda?fecha=${fechaSegura}&error=denegado`)

  await prisma.cita.deleteMany({ where: { id: cita.id, negocioId } })

  await registrarActividad({
    accion: "Eliminar",
    modulo: "Agenda",
    entidad: cita.ficha?.nombre ?? id,
    detalle: cita.motivo,
    negocioId,
  })

  revalidatePath("/agenda")
  redirect(`/agenda?fecha=${fechaSegura}&toast=deleted`)
}