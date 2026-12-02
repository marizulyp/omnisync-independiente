"use server"

import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import crypto from "crypto"

export async function guardarNuevaPassword(formData: FormData) {
  const token = (formData.get("token") as string)?.trim()
  const password = formData.get("password") as string

  if (!token || !password) return { error: "Datos incompletos." }
  if (password.length < 8 || password.length > 72) {
    return { error: "La contraseña debe tener entre 8 y 72 caracteres." }
  }

  try {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex")

    const tokenDb = await prisma.tokenRecuperacion.findUnique({
      where: { token: tokenHash },
    })

    if (!tokenDb) {
      return { error: "El enlace es inválido. Solicita uno nuevo." }
    }

    if (new Date() > tokenDb.expiracion) {
      await prisma.tokenRecuperacion.deleteMany({ where: { id: tokenDb.id } })
      return { error: "El enlace ha caducado. Por seguridad, solicita uno nuevo." }
    }

    const usuario = await prisma.usuario.findUnique({
      where: { email: tokenDb.email },
      select: { id: true, activo: true },
    })

    if (!usuario || !usuario.activo) {
      await prisma.tokenRecuperacion.deleteMany({ where: { id: tokenDb.id } })
      return { error: "El enlace es inválido. Solicita uno nuevo." }
    }

    const hashedPassword = await bcrypt.hash(password, 12)

    const resultado = await prisma.$transaction(async (tx) => {
      // Eliminamos primero de forma atómica para evitar doble uso concurrente
      const borrado = await tx.tokenRecuperacion.deleteMany({
        where: { id: tokenDb.id },
      })
      if (borrado.count !== 1) return false

      await tx.usuario.update({
        where: { id: usuario.id },
        data: { passwordHash: hashedPassword },
      })
      return true
    })

    if (!resultado) {
      return { error: "Este enlace ya fue utilizado. Solicita uno nuevo." }
    }

    return { success: true }
  } catch (error) {
    console.error("Error cambiando la contraseña:", error)
    return { error: "Ocurrió un error al guardar tu nueva contraseña." }
  }
}