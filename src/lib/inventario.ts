import type { Prisma, PrismaClient } from "@/generated/prisma/client"

export type TipoMovimiento = "entrada" | "salida" | "ajuste"

export const TIPOS_MOVIMIENTO: TipoMovimiento[] = ["entrada", "salida", "ajuste"]

export class StockInsuficienteError extends Error {
  constructor(producto?: { nombre: string; stock: number; unidad: string }) {
    super(
      producto
        ? `No hay suficiente stock de "${producto.nombre}" (disponible: ${producto.stock} ${producto.unidad})`
        : "No hay suficiente stock para esta salida"
    )
    this.name = "StockInsuficienteError"
  }
}

type DatosMovimiento = {
  productoId: string
  negocioId?: string
  tipo: TipoMovimiento
  cantidad: number
  motivo: string | null
  usuarioId: string | null
  facturaId?: string | null
}

// Registra un movimiento y actualiza el stock de forma atómica dentro de una transacción.
export async function aplicarMovimientoTx(
  tx: Prisma.TransactionClient,
  datos: DatosMovimiento
) {
  const {
    productoId,
    negocioId,
    tipo,
    cantidad,
    motivo,
    usuarioId,
    facturaId = null,
  } = datos

  if (!Number.isFinite(cantidad) || (tipo === "ajuste" ? cantidad < 0 : cantidad <= 0)) {
    throw new Error("La cantidad del movimiento no es válida")
  }

  const whereProducto = negocioId ? { id: productoId, negocioId } : { id: productoId }

  if (tipo === "salida") {
    const { count } = await tx.producto.updateMany({
      where: { ...whereProducto, stock: { gte: cantidad } },
      data: { stock: { decrement: cantidad } },
    })
    if (count === 0) {
      const producto = await tx.producto.findFirst({
        where: whereProducto,
        select: { nombre: true, stock: true, unidad: true },
      })
      if (!producto) throw new Error("Producto no encontrado")
      throw new StockInsuficienteError(producto)
    }
  } else {
    const { count } = await tx.producto.updateMany({
      where: whereProducto,
      data: { stock: tipo === "entrada" ? { increment: cantidad } : cantidad },
    })
    if (count === 0) throw new Error("Producto no encontrado")
  }

  const productoActualizado = await tx.producto.findFirstOrThrow({
    where: whereProducto,
    select: { nombre: true, stock: true, negocioId: true },
  })

  await tx.movimientoInventario.create({
    data: {
      negocioId: negocioId ?? productoActualizado.negocioId,
      productoId,
      tipo,
      cantidad,
      motivo,
      usuarioId,
      facturaId,
    },
  })

  return {
    nombre: productoActualizado.nombre,
    stock: productoActualizado.stock,
  }
}

// Igual que aplicarMovimientoTx, en su propia transacción.
export async function aplicarMovimiento(db: PrismaClient, datos: DatosMovimiento) {
  return db.$transaction((tx) => aplicarMovimientoTx(tx, datos))
}