"use server"

import { prisma } from "@/lib/prisma"
import { redirect } from "next/navigation"
import bcrypt from "bcryptjs"

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MODULO_REGEX = /^[a-z0-9_-]{2,40}$/

export async function registrarNegocio(formData: FormData) {
  const nombre = (formData.get("nombre") as string)?.trim()
  const apellido = (formData.get("apellido") as string)?.trim()
  const nombreNegocio = (formData.get("nombreNegocio") as string)?.trim()
  const tipoNegocio = (formData.get("tipoNegocio") as string)?.trim()
  const email = (formData.get("email") as string)?.trim().toLowerCase()
  const password = formData.get("password") as string
  const modulosRaw = formData.get("modulosActivos")

  if (!nombre || !apellido || !nombreNegocio || !tipoNegocio || !email || !password) {
    return { error: "Todos los campos son obligatorios." }
  }

  if (nombre.length > 80 || apellido.length > 80 || nombreNegocio.length > 120 || tipoNegocio.length > 50) {
    return { error: "Uno o más campos superan la longitud permitida." }
  }

  if (!EMAIL_REGEX.test(email) || email.length > 160) {
    return { error: "Ingresa un correo electrónico válido." }
  }

  if (password.length < 8 || password.length > 72) {
    return { error: "La contraseña debe tener entre 8 y 72 caracteres." }
  }

  let modulosActivos: string[] = []
  try {
    const parsed = JSON.parse(typeof modulosRaw === "string" ? modulosRaw : "[]")
    if (!Array.isArray(parsed)) {
      return { error: "Selección de módulos inválida." }
    }
    modulosActivos = Array.from(
      new Set(
        parsed.filter(
          (m): m is string => typeof m === "string" && MODULO_REGEX.test(m)
        )
      )
    ).slice(0, 15)
  } catch {
    return { error: "Selección de módulos inválida." }
  }

  const usuarioExistente = await prisma.usuario.findUnique({
    where: { email },
    select: { id: true },
  })
  if (usuarioExistente) {
    return { error: "Este correo electrónico ya está registrado en OrbiShift." }
  }

  try {
    await prisma.$transaction(async (tx) => {
      const nuevoNegocio = await tx.negocio.create({
        data: {
          nombre: nombreNegocio,
          tipoNegocio,
          modulosActivos,
        },
      })

      const passwordHash = await bcrypt.hash(password, 12)
      const nombreCompleto = `${nombre} ${apellido}`

      await tx.usuario.create({
        data: {
          nombre: nombreCompleto,
          email,
          passwordHash,
          rol: "admin",
          negocioId: nuevoNegocio.id,
        },
      })
    })
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return { error: "Este correo electrónico ya está registrado en OrbiShift." }
    }
    console.error("Error en registro:", error)
    return { error: "Ocurrió un error al crear tu sistema. Intenta de nuevo." }
  }

  redirect("/login?toast=registrado")
}