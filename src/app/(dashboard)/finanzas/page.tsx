import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { Icon } from "@/components/ui/Icon"
import type { MetodoPago, CategoriaEgreso } from "@/generated/prisma/client"
import { requirePermisoPagina } from "@/lib/permisos-server"
import { auth } from "@/auth"

const METODO_LABEL: Record<MetodoPago, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
  otro: "Otro",
}

const CATEGORIA_LABEL: Record<CategoriaEgreso, string> = {
  insumos: "Insumos",
  nomina: "Nómina",
  servicios: "Servicios",
  arriendo: "Arriendo",
  otro: "Otro",
}

function formatCOP(n: number) {
  return new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n)
}

function mesActualISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

function sumarMeses(mesISO: string, delta: number) {
  const [y, m] = mesISO.split("-").map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

function nombreMes(mesISO: string) {
  const [y, m] = mesISO.split("-").map(Number)
  const d = new Date(y, m - 1, 1)
  return d.toLocaleDateString("es-CO", { month: "long", year: "numeric" })
}

export default async function FinanzasPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>
}) {
  await requirePermisoPagina("finanzas", "ver")

  const session = await auth()
  const email = session?.user?.email ?? ""
  const usuarioDb = await prisma.usuario.findUnique({
    where: { email },
    select: { negocioId: true },
  })
  const negocioId = usuarioDb?.negocioId

  if (!negocioId) {
    return <div className="p-8 text-center text-red-500">Error: Usuario sin negocio asignado.</div>
  }

  const { mes: mesParam } = await searchParams
  const mes = mesParam && /^\d{4}-\d{2}$/.test(mesParam) ? mesParam : mesActualISO()
  const [y, m] = mes.split("-").map(Number)
  const inicio = new Date(y, m - 1, 1)
  const fin = new Date(y, m, 0, 23, 59, 59, 999)
  const esActual = mes === mesActualISO()

  const [cobros, egresos] = await Promise.all([
    prisma.cobro.findMany({ where: { negocioId, fecha: { gte: inicio, lte: fin } } }),
    prisma.egreso.findMany({ where: { negocioId, fecha: { gte: inicio, lte: fin } } }),
  ])

  const totalCobros = cobros.reduce((acc, c) => acc + c.monto, 0)
  const totalEgresos = egresos.reduce((acc, e) => acc + e.monto, 0)
  const gananciaNeta = totalCobros - totalEgresos

  const porMetodo = cobros.reduce<Record<string, number>>((acc, c) => {
    acc[c.metodoPago] = (acc[c.metodoPago] ?? 0) + c.monto
    return acc
  }, {})

  const porCategoria = egresos.reduce<Record<string, number>>((acc, e) => {
    acc[e.categoria] = (acc[e.categoria] ?? 0) + e.monto
    return acc
  }, {})

  const kpis = [
    {
      label: "Total ingresos",
      value: formatCOP(totalCobros),
      sub: `${cobros.length} registro${cobros.length !== 1 ? "s" : ""}`,
      icon: "trending_up",
      textClass: "text-emerald-600 dark:text-emerald-400",
      bgClass: "bg-emerald-100 dark:bg-emerald-500/15",
    },
    {
      label: "Total egresos",
      value: formatCOP(totalEgresos),
      sub: `${egresos.length} registro${egresos.length !== 1 ? "s" : ""}`,
      icon: "trending_down",
      textClass: "text-red-600 dark:text-red-400",
      bgClass: "bg-red-100 dark:bg-red-500/15",
    },
    {
      label: "Ganancia neta",
      value: formatCOP(gananciaNeta),
      sub: gananciaNeta >= 0 ? "Balance positivo" : "Balance negativo",
      icon: "account_balance_wallet",
      textClass: gananciaNeta >= 0
        ? "text-blue-900 dark:text-sky-400"
        : "text-red-600 dark:text-red-400",
      bgClass: gananciaNeta >= 0
        ? "bg-blue-50 dark:bg-sky-500/15"
        : "bg-red-100 dark:bg-red-500/15",
    },
    {
      label: "Margen",
      value: totalCobros > 0 ? `${Math.round((gananciaNeta / totalCobros) * 100)}%` : "—",
      sub: "Sobre ingresos",
      icon: "pie_chart",
      textClass: "text-violet-600 dark:text-violet-400",
      bgClass: "bg-violet-100 dark:bg-violet-500/15",
    },
  ]

  return (
    <div>
      {/* Encabezado */}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-[18px]">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.015em] text-[#0F1720]">Finanzas</h1>
          <p className="mt-[5px] font-mono text-[11.5px] tracking-[0.04em] text-[#64748B] uppercase">
            {nombreMes(mes).toUpperCase()} · CONTROL INTERNO
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/finanzas/egresos/nuevo"
            className="flex items-center gap-[7px] rounded-[7px] border border-[#E2E8F0] bg-white px-[13px] py-[9px] text-[13px] text-[#334155] hover:bg-[#F8FAFC] transition-colors"
          >
            <Icon name="remove_circle" size={15} className="text-red-600 dark:text-red-400" />
            Registrar egreso
          </Link>
          <Link
            href="/finanzas/cobros/nuevo"
            title="Ingresos que no son ventas (abonos, otros)"
            className="flex items-center gap-[7px] rounded-[7px] border border-[#E2E8F0] bg-white px-[13px] py-[9px] text-[13px] text-[#334155] hover:bg-[#F8FAFC] transition-colors"
          >
            <Icon name="add_circle" size={15} className="text-emerald-600 dark:text-emerald-400" />
            Registrar ingreso
          </Link>
          <Link
            href="/facturas/nueva"
            title="Factura + salida de inventario + ingreso, en un solo paso"
            className="flex items-center gap-[7px] rounded-[7px] bg-[#1E3A6E] px-[15px] py-[9px] text-[13px] font-semibold text-white hover:bg-[#162D57] transition-colors"
          >
            <Icon name="point_of_sale" size={15} className="text-white" />
            Nueva venta
          </Link>
        </div>
      </div>

      {/* Navegación de mes */}
      <div className="mb-6 flex items-center gap-2">
        <Link
          href={`/finanzas?mes=${sumarMeses(mes, -1)}`}
          className="flex items-center gap-1 rounded-[7px] border border-[#E2E8F0] bg-white px-3 py-[7px] text-[13px] text-[#475569] hover:bg-[#F8FAFC] transition-colors"
        >
          <Icon name="chevron_left" size={17} className="text-[#94A3B8]" />
          Anterior
        </Link>
        <Link
          href={`/finanzas?mes=${mesActualISO()}`}
          className={`rounded-[7px] border px-3 py-[7px] text-[13px] font-medium transition-colors ${
            esActual
              ? "border-[#1E3A6E] bg-[#E8EEFB] text-[#1E3A6E]"
              : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]"
          }`}
        >
          Mes actual
        </Link>
        <Link
          href={`/finanzas?mes=${sumarMeses(mes, 1)}`}
          className="flex items-center gap-1 rounded-[7px] border border-[#E2E8F0] bg-white px-3 py-[7px] text-[13px] text-[#475569] hover:bg-[#F8FAFC] transition-colors"
        >
          Siguiente
          <Icon name="chevron_right" size={17} className="text-[#94A3B8]" />
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid gap-3.5 mb-6" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px,1fr))" }}>
        {kpis.map((k) => (
          <div
            key={k.label}
            className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white p-4"
          >
            <div
              className={`mb-3 flex h-9 w-9 items-center justify-center rounded-[9px] ${k.bgClass}`}
            >
              <Icon name={k.icon} size={20} className={k.textClass} />
            </div>
            <p className={`font-mono text-[20px] font-bold leading-none ${k.textClass}`}>
              {k.value}
            </p>
            <p className="mt-1.5 text-[12px] text-[#64748B]">{k.label}</p>
            <p className="font-mono text-[10.5px] text-[#94A3B8]">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Desglose */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Ingresos por método */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white">
          <div className="flex items-center justify-between px-[18px] py-[13px] border-b border-[#EEF2F6] dark:border-white/10">
            <p className="text-[14px] font-semibold text-[#0F1720]">Ingresos por método de pago</p>
            <Link
              href="/finanzas/cobros"
              className="flex items-center gap-1 text-[12.5px] text-[#1E3A6E] hover:underline"
            >
              Ver todos
              <Icon name="arrow_forward" size={14} className="text-[#1E3A6E]" />
            </Link>
          </div>
          <div className="p-[18px]">
            {Object.keys(porMetodo).length === 0 ? (
              <p className="text-[12.5px] text-[#94A3B8]">Sin ingresos este mes</p>
            ) : (
              <div className="flex flex-col gap-3">
                {Object.entries(porMetodo).map(([metodo, total]) => {
                  const pct = totalCobros > 0 ? Math.round((total / totalCobros) * 100) : 0
                  return (
                    <div key={metodo}>
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[13px] text-[#475569]">
                          {METODO_LABEL[metodo as MetodoPago]}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[12px] text-[#94A3B8]">{pct}%</span>
                          <span className="font-mono text-[13px] font-semibold text-[#0F1720]">
                            {formatCOP(total)}
                          </span>
                        </div>
                      </div>
                      <div className="h-[4px] rounded-full bg-[#F1F5F9] dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-blue-900 dark:bg-emerald-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Egresos por categoría */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white">
          <div className="flex items-center justify-between px-[18px] py-[13px] border-b border-[#EEF2F6] dark:border-white/10">
            <p className="text-[14px] font-semibold text-[#0F1720]">Egresos por categoría</p>
            <Link
              href="/finanzas/egresos"
              className="flex items-center gap-1 text-[12.5px] text-[#1E3A6E] hover:underline"
            >
              Ver todos
              <Icon name="arrow_forward" size={14} className="text-[#1E3A6E]" />
            </Link>
          </div>
          <div className="p-[18px]">
            {Object.keys(porCategoria).length === 0 ? (
              <p className="text-[12.5px] text-[#94A3B8]">Sin egresos este mes</p>
            ) : (
              <div className="flex flex-col gap-3">
                {Object.entries(porCategoria).map(([cat, total]) => {
                  const pct = totalEgresos > 0 ? Math.round((total / totalEgresos) * 100) : 0
                  return (
                    <div key={cat}>
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[13px] text-[#475569]">
                          {CATEGORIA_LABEL[cat as CategoriaEgreso]}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[12px] text-[#94A3B8]">{pct}%</span>
                          <span className="font-mono text-[13px] font-semibold text-[#0F1720]">
                            {formatCOP(total)}
                          </span>
                        </div>
                      </div>
                      <div className="h-[4px] rounded-full bg-[#F1F5F9] dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-red-600 dark:bg-red-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <p className="mt-5 text-[11.5px] text-[#94A3B8]">
        Control interno de ingresos y egresos. Los ingresos se registran automáticamente al crear una factura.
      </p>
    </div>
  )
}