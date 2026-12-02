"use server"

import { prisma } from "@/lib/prisma"
import { requirePermiso } from "@/lib/permisos-server"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { registrarActividad } from "@/lib/auditoria"
import { parseFechaLocal } from "@/lib/fechas"

export type ActionState = { error?: string }

function toDate(value: FormDataEntryValue | null): Date | null {
  if (!value || typeof value !== "string" || !value.trim()) return null
  const d = parseFechaLocal(value.trim())
  return isNaN(d.getTime()) ? null : d
}

function strInt(formData: FormData, field: string): number | null {
  const v = (formData.get(field) as string)?.trim()
  if (!v) return null
  const n = parseInt(v, 10)
  return Number.isFinite(n) ? n : null
}

function strFloat(formData: FormData, field: string): number | null {
  const v = (formData.get(field) as string)?.trim()
  if (!v) return null
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : null
}

function textoLimpio(formData: FormData, field: string, max = 2000): string | null {
  const v = formData.get(field)
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null
}

function construirDetallesAtencion(formData: FormData) {
  return {
    anamnesis: textoLimpio(formData, "anamnesis"),
    sintomas: textoLimpio(formData, "sintomas"),
    examenFisico: textoLimpio(formData, "examenFisico"),
    diagnostico: textoLimpio(formData, "diagnostico"),
    tratamiento: textoLimpio(formData, "tratamiento"),
    plan: textoLimpio(formData, "plan"),
    observaciones: textoLimpio(formData, "observaciones"),
    peso: strFloat(formData, "peso"),
    temperatura: strFloat(formData, "temperatura"),
    frecuenciaCardiaca: strInt(formData, "frecuenciaCardiaca"),
    frecuenciaRespiratoria: strInt(formData, "frecuenciaRespiratoria"),
    condicionCorporal: strInt(formData, "condicionCorporal"),
    mucosas: textoLimpio(formData, "mucosas", 200),
  }
}

async function buscarFichaSegura(fichaId: string, negocioId: string) {
  return prisma.ficha.findFirst({
    where: { id: fichaId, negocioId },
    select: { id: true, nombre: true },
  })
}

// ── Consultas -> Atenciones ─────────────────────────────────────────────────

export async function crearConsulta(
  mascotaId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("atenciones", "editar")
  const { negocioId, userId } = ctx

  const motivo = textoLimpio(formData, "motivo", 300)
  if (!motivo) return { error: "El motivo es obligatorio" }

  const ficha = await buscarFichaSegura(mascotaId, negocioId)
  if (!ficha) return { error: "Acceso denegado o ficha no encontrada" }

  const fechaRaw = formData.get("fecha")
  const fecha = fechaRaw && String(fechaRaw).trim() ? toDate(fechaRaw) : new Date()
  if (!fecha) return { error: "La fecha ingresada no es válida" }

  try {
    await prisma.atencion.create({
      data: {
        negocioId,
        fichaId: ficha.id,
        especialistaId: userId,
        fecha,
        motivo,
        detalles: construirDetallesAtencion(formData),
      },
    })
  } catch (error) {
    console.error("Error crearConsulta:", error)
    return { error: "Error al guardar el registro" }
  }

  await registrarActividad({
    accion: "Crear",
    modulo: "Historial",
    entidad: ficha.nombre,
    detalle: `Atención: ${motivo}`,
    negocioId,
  })

  revalidatePath(`/fichas/${ficha.id}`)
  redirect(`/fichas/${ficha.id}?toast=created`)
}

export async function actualizarConsulta(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("atenciones", "editar")
  const { negocioId } = ctx

  const id = (formData.get("id") as string)?.trim()
  const motivo = textoLimpio(formData, "motivo", 300)

  if (!id) return { error: "Atención inválida" }
  if (!motivo) return { error: "El motivo es obligatorio" }

  const atencionExistente = await prisma.atencion.findFirst({
    where: { id, negocioId },
    select: { id: true, fichaId: true, ficha: { select: { nombre: true } } },
  })
  if (!atencionExistente) return { error: "Atención no encontrada o sin acceso" }

  const fechaRaw = formData.get("fecha")
  const fecha = fechaRaw && String(fechaRaw).trim() ? toDate(fechaRaw) : undefined
  if (fechaRaw && String(fechaRaw).trim() && !fecha) {
    return { error: "La fecha ingresada no es válida" }
  }

  try {
    await prisma.atencion.updateMany({
      where: { id: atencionExistente.id, negocioId },
      data: {
        fecha: fecha ?? undefined,
        motivo,
        detalles: construirDetallesAtencion(formData),
      },
    })
  } catch (error) {
    console.error("Error actualizarConsulta:", error)
    return { error: "Error al actualizar la atención" }
  }

  await registrarActividad({
    accion: "Editar",
    modulo: "Historial",
    entidad: atencionExistente.ficha.nombre,
    detalle: `Atención: ${motivo}`,
    negocioId,
  })

  revalidatePath(`/fichas/${atencionExistente.fichaId}`)
  redirect(`/fichas/${atencionExistente.fichaId}?toast=updated`)
}

export async function eliminarConsulta(id: string, _mascotaId: string) {
  const { ctx } = await requirePermiso("atenciones", "eliminar")
  const { negocioId } = ctx

  const atencion = await prisma.atencion.findFirst({
    where: { id, negocioId },
    select: { id: true, fichaId: true, motivo: true, ficha: { select: { nombre: true } } },
  })
  if (!atencion) redirect("/fichas")

  await prisma.atencion.deleteMany({ where: { id: atencion.id, negocioId } })

  await registrarActividad({
    accion: "Eliminar",
    modulo: "Historial",
    entidad: atencion.ficha?.nombre ?? id,
    detalle: atencion.motivo,
    negocioId,
  })

  revalidatePath(`/fichas/${atencion.fichaId}`)
  redirect(`/fichas/${atencion.fichaId}?toast=deleted`)
}

// ── Vacunas -> Controles Preventivos ────────────────────────────────────────

export async function crearVacuna(
  mascotaId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("controles", "editar")
  const { negocioId, userId } = ctx

  const nombre = textoLimpio(formData, "nombre", 200)
  const fecha = toDate(formData.get("fecha"))

  if (!nombre) return { error: "El nombre es obligatorio" }
  if (!fecha) return { error: "La fecha es obligatoria y debe ser válida" }

  const ficha = await buscarFichaSegura(mascotaId, negocioId)
  if (!ficha) return { error: "Acceso denegado o ficha no encontrada" }

  try {
    const lote = textoLimpio(formData, "lote", 100)
    const notasForm = textoLimpio(formData, "notas", 1000)
    const notas = lote ? `Lote: ${lote}\n${notasForm || ""}` : notasForm

    await prisma.controlPreventivo.create({
      data: {
        fichaId: ficha.id,
        especialistaId: userId,
        tipo: "Vacuna",
        nombre,
        fecha,
        proximaFecha: toDate(formData.get("proximaDosis")),
        notas,
      },
    })
  } catch (error) {
    console.error("Error crearVacuna:", error)
    return { error: "Error al guardar el control" }
  }

  revalidatePath(`/fichas/${ficha.id}`)
  redirect(`/fichas/${ficha.id}?toast=created`)
}

export async function actualizarVacuna(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("controles", "editar")
  const { negocioId } = ctx

  const id = (formData.get("id") as string)?.trim()
  const nombre = textoLimpio(formData, "nombre", 200)
  const fecha = toDate(formData.get("fecha"))

  if (!id || !nombre || !fecha) return { error: "Datos incompletos o fecha inválida" }

  const controlExistente = await prisma.controlPreventivo.findFirst({
    where: { id, ficha: { negocioId } },
    select: { id: true, fichaId: true },
  })
  if (!controlExistente) return { error: "Registro no encontrado o sin acceso" }

  try {
    const lote = textoLimpio(formData, "lote", 100)
    const notasForm = textoLimpio(formData, "notas", 1000)
    const notas = lote ? `Lote: ${lote}\n${notasForm || ""}` : notasForm

    await prisma.controlPreventivo.updateMany({
      where: { id: controlExistente.id, ficha: { negocioId } },
      data: {
        nombre,
        fecha,
        proximaFecha: toDate(formData.get("proximaDosis")),
        notas,
      },
    })
  } catch (error) {
    console.error("Error actualizarVacuna:", error)
    return { error: "Error al actualizar" }
  }

  revalidatePath(`/fichas/${controlExistente.fichaId}`)
  redirect(`/fichas/${controlExistente.fichaId}?toast=updated`)
}

export async function eliminarVacuna(id: string, _mascotaId: string) {
  const { ctx } = await requirePermiso("controles", "eliminar")
  const { negocioId } = ctx

  const control = await prisma.controlPreventivo.findFirst({
    where: { id, ficha: { negocioId } },
    select: { id: true, fichaId: true },
  })
  if (!control) redirect("/fichas")

  await prisma.controlPreventivo.deleteMany({
    where: { id: control.id, ficha: { negocioId } },
  })

  revalidatePath(`/fichas/${control.fichaId}`)
  redirect(`/fichas/${control.fichaId}?toast=deleted`)
}

// ── Desparasitaciones -> Controles Preventivos ──────────────────────────────

export async function crearDesparasitacion(
  mascotaId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("controles", "editar")
  const { negocioId, userId } = ctx

  const fecha = toDate(formData.get("fecha"))
  if (!fecha) return { error: "La fecha es obligatoria y debe ser válida" }

  const ficha = await buscarFichaSegura(mascotaId, negocioId)
  if (!ficha) return { error: "Acceso denegado o ficha no encontrada" }

  const tipoD = textoLimpio(formData, "tipo", 40) || "interna"
  const producto = textoLimpio(formData, "producto", 200) || "Genérico"

  try {
    await prisma.controlPreventivo.create({
      data: {
        fichaId: ficha.id,
        especialistaId: userId,
        tipo: `Desparasitación ${tipoD}`,
        nombre: producto,
        fecha,
        proximaFecha: toDate(formData.get("proximaDosis")),
        notas: textoLimpio(formData, "notas", 1000),
      },
    })
  } catch (error) {
    console.error("Error crearDesparasitacion:", error)
    return { error: "Error al guardar" }
  }

  revalidatePath(`/fichas/${ficha.id}`)
  redirect(`/fichas/${ficha.id}?toast=created`)
}

export async function actualizarDesparasitacion(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("controles", "editar")
  const { negocioId } = ctx

  const id = (formData.get("id") as string)?.trim()
  const fecha = toDate(formData.get("fecha"))

  if (!id || !fecha) return { error: "Datos incompletos o fecha inválida" }

  const controlExistente = await prisma.controlPreventivo.findFirst({
    where: { id, ficha: { negocioId } },
    select: { id: true, fichaId: true },
  })
  if (!controlExistente) return { error: "Registro no encontrado o sin acceso" }

  const tipoD = textoLimpio(formData, "tipo", 40) || "interna"
  const producto = textoLimpio(formData, "producto", 200) || "Genérico"

  try {
    await prisma.controlPreventivo.updateMany({
      where: { id: controlExistente.id, ficha: { negocioId } },
      data: {
        tipo: `Desparasitación ${tipoD}`,
        nombre: producto,
        fecha,
        proximaFecha: toDate(formData.get("proximaDosis")),
        notas: textoLimpio(formData, "notas", 1000),
      },
    })
  } catch (error) {
    console.error("Error actualizarDesparasitacion:", error)
    return { error: "Error al actualizar" }
  }

  revalidatePath(`/fichas/${controlExistente.fichaId}`)
  redirect(`/fichas/${controlExistente.fichaId}?toast=updated`)
}

export async function eliminarDesparasitacion(id: string, _mascotaId: string) {
  const { ctx } = await requirePermiso("controles", "eliminar")
  const { negocioId } = ctx

  const control = await prisma.controlPreventivo.findFirst({
    where: { id, ficha: { negocioId } },
    select: { id: true, fichaId: true },
  })
  if (!control) redirect("/fichas")

  await prisma.controlPreventivo.deleteMany({
    where: { id: control.id, ficha: { negocioId } },
  })

  revalidatePath(`/fichas/${control.fichaId}`)
  redirect(`/fichas/${control.fichaId}?toast=deleted`)
}