"use server"

import { prisma } from "@/lib/prisma"
import { requirePermiso } from "@/lib/permisos-server"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import type { MetodoPago, CategoriaEgreso } from "@/generated/prisma/client"
import { registrarActividad } from "@/lib/auditoria"
import { parseFechaLocal } from "@/lib/fechas"

export type ActionState = { error?: string }

const METODOS_PAGO: MetodoPago[] = ["efectivo", "tarjeta", "transferencia", "otro"]
const CATEGORIAS_EGRESO: CategoriaEgreso[] = ["insumos", "nomina", "servicios", "arriendo", "otro"]

function toMetodoPago(v: unknown): MetodoPago {
  return METODOS_PAGO.includes(v as MetodoPago) ? (v as MetodoPago) : "efectivo"
}

function toCategoriaEgreso(v: unknown): CategoriaEgreso {
  return CATEGORIAS_EGRESO.includes(v as CategoriaEgreso) ? (v as CategoriaEgreso) : "otro"
}

async function validarRelacionesNegocio(
  negocioId: string,
  clienteId: string | null,
  fichaId: string | null
): Promise<string | null> {
  if (clienteId) {
    const cliente = await prisma.cliente.findFirst({
      where: { id: clienteId, negocioId },
      select: { id: true },
    })
    if (!cliente) return "El cliente seleccionado no pertenece a tu negocio"
  }

  if (fichaId) {
    const ficha = await prisma.ficha.findFirst({
      where: { id: fichaId, negocioId },
      select: { id: true },
    })
    if (!ficha) return "El paciente / ficha seleccionada no pertenece a tu negocio"
  }

  return null
}

// ── Cobros (recibo interno) ──────────────────────────────────────────────────

export async function crearCobro(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("cobros", "editar")
  const { negocioId, userId } = ctx

  const concepto = (formData.get("concepto") as string)?.trim()
  if (!concepto) return { error: "El concepto es obligatorio" }

  const montoStr = (formData.get("monto") as string)?.trim()
  const monto = montoStr ? parseFloat(montoStr) : NaN
  if (!Number.isFinite(monto) || monto <= 0) {
    return { error: "El monto debe ser mayor a cero" }
  }

  const clienteId = (formData.get("clienteId") as string)?.trim() || null
  const fichaIdRaw = (formData.get("fichaId") || formData.get("mascotaId")) as string
  const fichaId = fichaIdRaw?.trim() || null

  const errorRelacion = await validarRelacionesNegocio(negocioId, clienteId, fichaId)
  if (errorRelacion) return { error: errorRelacion }

  const fechaStr = (formData.get("fecha") as string)?.trim()
  const fecha = fechaStr ? parseFechaLocal(fechaStr) : new Date()
  if (isNaN(fecha.getTime())) return { error: "La fecha ingresada no es válida" }

  try {
    await prisma.cobro.create({
      data: {
        negocioId,
        concepto,
        monto,
        metodoPago: toMetodoPago(formData.get("metodoPago")),
        fecha,
        clienteId,
        fichaId,
        usuarioId: userId,
        notas: (formData.get("notas") as string)?.trim() || null,
      },
    })
  } catch (error) {
    console.error("Error crearCobro:", error)
    return { error: "Error al registrar el cobro" }
  }

  await registrarActividad({
    accion: "Crear",
    modulo: "Finanzas",
    entidad: concepto,
    detalle: `Ingreso $${monto.toLocaleString("es-CO")}`,
    negocioId,
  })

  revalidatePath("/finanzas")
  revalidatePath("/finanzas/cobros")
  redirect("/finanzas/cobros?toast=created")
}

export async function actualizarCobro(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("cobros", "editar")
  const { negocioId } = ctx

  const id = (formData.get("id") as string)?.trim()
  if (!id) return { error: "Cobro inválido" }

  const concepto = (formData.get("concepto") as string)?.trim()
  if (!concepto) return { error: "El concepto es obligatorio" }

  const montoStr = (formData.get("monto") as string)?.trim()
  const monto = montoStr ? parseFloat(montoStr) : NaN
  if (!Number.isFinite(monto) || monto <= 0) {
    return { error: "El monto debe ser mayor a cero" }
  }

  const clienteId = (formData.get("clienteId") as string)?.trim() || null
  const fichaIdRaw = (formData.get("fichaId") || formData.get("mascotaId")) as string
  const fichaId = fichaIdRaw?.trim() || null

  const errorRelacion = await validarRelacionesNegocio(negocioId, clienteId, fichaId)
  if (errorRelacion) return { error: errorRelacion }

  const fechaStr = (formData.get("fecha") as string)?.trim()
  const fecha = fechaStr ? parseFechaLocal(fechaStr) : undefined
  if (fecha && isNaN(fecha.getTime())) return { error: "La fecha ingresada no es válida" }

  try {
    const actualizado = await prisma.cobro.updateMany({
      where: { id, negocioId },
      data: {
        concepto,
        monto,
        metodoPago: toMetodoPago(formData.get("metodoPago")),
        fecha,
        clienteId,
        fichaId,
        notas: (formData.get("notas") as string)?.trim() || null,
      },
    })
    if (actualizado.count === 0) {
      return { error: "Cobro no encontrado" }
    }
  } catch (error) {
    console.error("Error actualizarCobro:", error)
    return { error: "Error al actualizar el cobro" }
  }

  await registrarActividad({
    accion: "Editar",
    modulo: "Finanzas",
    entidad: concepto,
    detalle: `Ingreso $${monto.toLocaleString("es-CO")}`,
    negocioId,
  })

  revalidatePath("/finanzas")
  revalidatePath("/finanzas/cobros")
  redirect("/finanzas/cobros?toast=updated")
}

export async function eliminarCobro(id: string) {
  const { ctx } = await requirePermiso("cobros", "eliminar")
  const { negocioId } = ctx

  const cobro = await prisma.cobro.findFirst({
    where: { id, negocioId },
    select: { id: true, concepto: true, monto: true },
  })
  if (!cobro) redirect("/finanzas/cobros")

  await prisma.cobro.deleteMany({ where: { id: cobro.id, negocioId } })

  await registrarActividad({
    accion: "Eliminar",
    modulo: "Finanzas",
    entidad: cobro.concepto,
    detalle: `Ingreso $${cobro.monto.toLocaleString("es-CO")}`,
    negocioId,
  })

  revalidatePath("/finanzas")
  revalidatePath("/finanzas/cobros")
  redirect("/finanzas/cobros?toast=deleted")
}

// ── Egresos ───────────────────────────────────────────────────────────────────

export async function crearEgreso(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("egresos", "editar")
  const { negocioId, userId } = ctx

  const concepto = (formData.get("concepto") as string)?.trim()
  if (!concepto) return { error: "El concepto es obligatorio" }

  const montoStr = (formData.get("monto") as string)?.trim()
  const monto = montoStr ? parseFloat(montoStr) : NaN
  if (!Number.isFinite(monto) || monto <= 0) {
    return { error: "El monto debe ser mayor a cero" }
  }

  const fechaStr = (formData.get("fecha") as string)?.trim()
  const fecha = fechaStr ? parseFechaLocal(fechaStr) : new Date()
  if (isNaN(fecha.getTime())) return { error: "La fecha ingresada no es válida" }

  try {
    await prisma.egreso.create({
      data: {
        negocioId,
        concepto,
        monto,
        categoria: toCategoriaEgreso(formData.get("categoria")),
        fecha,
        proveedor: (formData.get("proveedor") as string)?.trim() || null,
        usuarioId: userId,
        notas: (formData.get("notas") as string)?.trim() || null,
      },
    })
  } catch (error) {
    console.error("Error crearEgreso:", error)
    return { error: "Error al registrar el egreso" }
  }

  await registrarActividad({
    accion: "Crear",
    modulo: "Finanzas",
    entidad: concepto,
    detalle: `Egreso $${monto.toLocaleString("es-CO")}`,
    negocioId,
  })

  revalidatePath("/finanzas")
  revalidatePath("/finanzas/egresos")
  redirect("/finanzas/egresos?toast=created")
}

export async function actualizarEgreso(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("egresos", "editar")
  const { negocioId } = ctx

  const id = (formData.get("id") as string)?.trim()
  if (!id) return { error: "Egreso inválido" }

  const concepto = (formData.get("concepto") as string)?.trim()
  if (!concepto) return { error: "El concepto es obligatorio" }

  const montoStr = (formData.get("monto") as string)?.trim()
  const monto = montoStr ? parseFloat(montoStr) : NaN
  if (!Number.isFinite(monto) || monto <= 0) {
    return { error: "El monto debe ser mayor a cero" }
  }

  const fechaStr = (formData.get("fecha") as string)?.trim()
  const fecha = fechaStr ? parseFechaLocal(fechaStr) : undefined
  if (fecha && isNaN(fecha.getTime())) return { error: "La fecha ingresada no es válida" }

  try {
    const actualizado = await prisma.egreso.updateMany({
      where: { id, negocioId },
      data: {
        concepto,
        monto,
        categoria: toCategoriaEgreso(formData.get("categoria")),
        fecha,
        proveedor: (formData.get("proveedor") as string)?.trim() || null,
        notas: (formData.get("notas") as string)?.trim() || null,
      },
    })
    if (actualizado.count === 0) {
      return { error: "Egreso no encontrado" }
    }
  } catch (error) {
    console.error("Error actualizarEgreso:", error)
    return { error: "Error al actualizar el egreso" }
  }

  await registrarActividad({
    accion: "Editar",
    modulo: "Finanzas",
    entidad: concepto,
    detalle: `Egreso $${monto.toLocaleString("es-CO")}`,
    negocioId,
  })

  revalidatePath("/finanzas")
  revalidatePath("/finanzas/egresos")
  redirect("/finanzas/egresos?toast=updated")
}

export async function eliminarEgreso(id: string) {
  const { ctx } = await requirePermiso("egresos", "eliminar")
  const { negocioId } = ctx

  const egreso = await prisma.egreso.findFirst({
    where: { id, negocioId },
    select: { id: true, concepto: true, monto: true },
  })
  if (!egreso) redirect("/finanzas/egresos")

  await prisma.egreso.deleteMany({ where: { id: egreso.id, negocioId } })

  await registrarActividad({
    accion: "Eliminar",
    modulo: "Finanzas",
    entidad: egreso.concepto,
    detalle: `Egreso $${egreso.monto.toLocaleString("es-CO")}`,
    negocioId,
  })

  revalidatePath("/finanzas")
  revalidatePath("/finanzas/egresos")
  redirect("/finanzas/egresos?toast=deleted")
}