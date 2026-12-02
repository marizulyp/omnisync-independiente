import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requerirContextoApi, sanitizarCeldaExcel } from "@/lib/auth-guard"
import { tienePermiso } from "@/lib/permisos"
import * as XLSX from "xlsx"
import { CLINICA_ARCHIVO } from "@/config/clinica"

function slugArchivo(nombre: string) {
  return (
    nombre
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || CLINICA_ARCHIVO
  )
}

const CATEGORIA_LABEL: Record<string, string> = {
  medicamento: "Medicamento",
  alimento: "Alimento",
  accesorio: "Accesorio",
  higiene: "Higiene",
  otro: "Otro",
}

function formatCOP(n: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(n)
}

export async function GET() {
  const authResult = await requerirContextoApi()
  if (!authResult.ok) return authResult.response
  const { rol, negocioId, negocioNombre } = authResult.ctx

  if (!tienePermiso(rol, "inventario", "ver")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  const productos = await prisma.producto.findMany({
    where: { negocioId },
    orderBy: [{ categoria: "asc" }, { nombre: "asc" }],
  })

  const filas = productos.map((p) => ({
    Nombre: sanitizarCeldaExcel(p.nombre),
    Categoría: sanitizarCeldaExcel(CATEGORIA_LABEL[p.categoria] ?? p.categoria),
    Notas: sanitizarCeldaExcel(p.notas ?? ""),
    Proveedor: sanitizarCeldaExcel(p.proveedor ?? ""),
    Stock: p.stock,
    "Stock mínimo": p.stockMinimo,
    "Alerta stock": p.stockMinimo > 0 && p.stock <= p.stockMinimo ? "⚠ Stock bajo" : "OK",
    "Precio costo (COP)": p.precioCosto ?? "",
    "Precio venta (COP)": p.precioVenta ?? "",
    "Valor en inventario (COP)":
      p.precioCosto != null ? formatCOP(p.stock * p.precioCosto) : "",
    "Última actualización": p.actualizadoEn
      ? p.actualizadoEn.toLocaleDateString("es-CO", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })
      : "",
  }))

  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.json_to_sheet(filas)
  ws["!cols"] = [
    { wch: 28 }, { wch: 14 }, { wch: 30 }, { wch: 22 }, { wch: 8 },
    { wch: 14 }, { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 22 }, { wch: 20 },
  ]
  XLSX.utils.book_append_sheet(wb, ws, "Inventario")

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" })
  const ahora = new Date()
  const ddmmaaaa = `${String(ahora.getDate()).padStart(2, "0")}${String(ahora.getMonth() + 1).padStart(2, "0")}${ahora.getFullYear()}`
  const hhmm = `${String(ahora.getHours()).padStart(2, "0")}${String(ahora.getMinutes()).padStart(2, "0")}`
  const nombreArchivo = `Inventario_${slugArchivo(negocioNombre)}_${ddmmaaaa}_${hhmm}.xlsx`

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
    },
  })
}