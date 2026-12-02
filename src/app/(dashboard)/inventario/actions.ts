"use server"

import { prisma } from "@/lib/prisma"
import { requirePermiso } from "@/lib/permisos-server"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { registrarActividad } from "@/lib/auditoria"
import {
  aplicarMovimiento,
  StockInsuficienteError,
  TIPOS_MOVIMIENTO,
  type TipoMovimiento,
} from "@/lib/inventario"

export type ActionState = { error?: string }

function parseNumeroNoNegativo(value: FormDataEntryValue | null): number | null {
  const str = typeof value === "string" ? value.trim() : ""
  if (!str) return null
  const n = parseFloat(str)
  if (!Number.isFinite(n) || n < 0) return null
  return n
}

export async function crearProducto(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("inventario", "editar")
  const { negocioId } = ctx

  const nombre = (formData.get("nombre") as string)?.trim()
  if (!nombre || nombre.length > 160) {
    return { error: "El nombre del producto es obligatorio" }
  }

  const stockInicial = parseNumeroNoNegativo(formData.get("stock")) ?? 0
  const stockMinimo = parseNumeroNoNegativo(formData.get("stockMinimo")) ?? 0

  try {
    await prisma.producto.create({
      data: {
        negocioId,
        nombre,
        categoria: (formData.get("categoria") as string)?.trim().slice(0, 60) || "otro",
        unidad: (formData.get("unidad") as string)?.trim().slice(0, 40) || "unidad",
        stock: stockInicial,
        stockMinimo,
        precioCosto: parseNumeroNoNegativo(formData.get("precioCosto")),
        precioVenta: parseNumeroNoNegativo(formData.get("precioVenta")),
        proveedor: (formData.get("proveedor") as string)?.trim().slice(0, 120) || null,
        notas: (formData.get("notas") as string)?.trim().slice(0, 1000) || null,
      },
    })
  } catch (error) {
    console.error("Error crearProducto:", error)
    return { error: "Error al crear el producto" }
  }

  await registrarActividad({
    accion: "Crear",
    modulo: "Inventario",
    entidad: nombre,
    negocioId,
  })

  revalidatePath("/inventario")
  redirect("/inventario?toast=created")
}

export async function actualizarProducto(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("inventario", "editar")
  const { negocioId } = ctx

  const id = (formData.get("id") as string)?.trim()
  const nombre = (formData.get("nombre") as string)?.trim()

  if (!id) return { error: "Producto inválido" }
  if (!nombre || nombre.length > 160) {
    return { error: "El nombre del producto es obligatorio" }
  }

  try {
    const actualizado = await prisma.producto.updateMany({
      where: { id, negocioId },
      data: {
        nombre,
        categoria: (formData.get("categoria") as string)?.trim().slice(0, 60) || "otro",
        unidad: (formData.get("unidad") as string)?.trim().slice(0, 40) || "unidad",
        stockMinimo: parseNumeroNoNegativo(formData.get("stockMinimo")) ?? 0,
        precioCosto: parseNumeroNoNegativo(formData.get("precioCosto")),
        precioVenta: parseNumeroNoNegativo(formData.get("precioVenta")),
        proveedor: (formData.get("proveedor") as string)?.trim().slice(0, 120) || null,
        notas: (formData.get("notas") as string)?.trim().slice(0, 1000) || null,
      },
    })
    if (actualizado.count === 0) {
      return { error: "Acceso denegado o producto no encontrado" }
    }
  } catch (error) {
    console.error("Error actualizarProducto:", error)
    return { error: "Error al actualizar el producto" }
  }

  await registrarActividad({
    accion: "Editar",
    modulo: "Inventario",
    entidad: nombre,
    negocioId,
  })

  revalidatePath("/inventario")
  revalidatePath(`/inventario/${id}`)
  redirect("/inventario?toast=updated")
}

export async function eliminarProducto(id: string) {
  const { ctx } = await requirePermiso("inventario", "eliminar")
  const { negocioId } = ctx

  const producto = await prisma.producto.findFirst({
    where: { id, negocioId },
    select: { id: true, nombre: true },
  })
  if (!producto) redirect("/inventario")

  await prisma.producto.deleteMany({ where: { id: producto.id, negocioId } })

  await registrarActividad({
    accion: "Eliminar",
    modulo: "Inventario",
    entidad: producto.nombre,
    negocioId,
  })

  revalidatePath("/inventario")
  redirect("/inventario?toast=deleted")
}

export async function registrarMovimiento(
  productoId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { ctx } = await requirePermiso("inventario", "movimientos")
  const { negocioId, userId } = ctx

  const tipo = formData.get("tipo") as TipoMovimiento
  const cantidad = parseNumeroNoNegativo(formData.get("cantidad"))

  if (!TIPOS_MOVIMIENTO.includes(tipo)) {
    return { error: "Tipo de movimiento no válido" }
  }
  if (cantidad === null || (tipo !== "ajuste" && cantidad <= 0)) {
    return { error: "La cantidad debe ser mayor a cero" }
  }

  let producto: { nombre: string; stock: number }
  try {
    producto = await aplicarMovimiento(prisma, {
      productoId,
      negocioId,
      tipo,
      cantidad,
      motivo: (formData.get("motivo") as string)?.trim().slice(0, 300) || null,
      usuarioId: userId,
    })
  } catch (e: unknown) {
    if (
      e instanceof StockInsuficienteError ||
      (typeof e === "object" && e !== null && "name" in e && (e as { name?: string }).name === "StockInsuficienteError")
    ) {
      return { error: (e as Error).message }
    }
    if ((e as { code?: string })?.code === "P2025") {
      return { error: "Producto no encontrado" }
    }
    console.error("Error registrarMovimiento:", e)
    return { error: "Error al registrar el movimiento" }
  }

  await registrarActividad({
    accion: "Editar",
    modulo: "Inventario",
    entidad: producto.nombre,
    detalle: `Movimiento ${tipo} — ${cantidad} unidades (stock: ${producto.stock})`,
    negocioId,
  })

  revalidatePath("/inventario")
  revalidatePath(`/inventario/${productoId}`)
  redirect(`/inventario/${productoId}?toast=updated`)
}