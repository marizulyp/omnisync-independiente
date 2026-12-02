"use server"

import { prisma } from "@/lib/prisma"
import { Resend } from "resend"
import crypto from "crypto"

const resend = new Resend(process.env.RESEND_API_KEY)
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const COOLDOWN_MS = 60 * 1000 // 60 segundos entre solicitudes por correo

function escaparHtml(texto: string) {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

export async function solicitarRecuperacion(formData: FormData) {
  const email = (formData.get("email") as string)?.trim().toLowerCase()
  if (!email || !EMAIL_REGEX.test(email)) {
    return { error: "Ingresa un correo electrónico válido." }
  }

  try {
    const usuario = await prisma.usuario.findUnique({
      where: { email },
      select: { nombre: true, activo: true },
    })

    // No revelar si el correo existe o está inactivo
    if (!usuario || !usuario.activo) return { success: true }

    // Evitar spam / agotamiento de cuota de correos
    const tokenReciente = await prisma.tokenRecuperacion.findFirst({
      where: { email },
      orderBy: { creadoEn: "desc" },
      select: { creadoEn: true },
    })
    if (tokenReciente && Date.now() - tokenReciente.creadoEn.getTime() < COOLDOWN_MS) {
      return { success: true }
    }

    const tokenPlano = crypto.randomBytes(32).toString("hex")
    const tokenHash = crypto.createHash("sha256").update(tokenPlano).digest("hex")
    const expiracion = new Date(Date.now() + 1000 * 60 * 60) // 1 hora

    await prisma.$transaction([
      prisma.tokenRecuperacion.deleteMany({ where: { email } }),
      prisma.tokenRecuperacion.create({
        data: { email, token: tokenHash, expiracion },
      }),
    ])

    const urlBase = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "")
    const enlaceRecuperacion = `${urlBase}/restablecer?token=${tokenPlano}`
    const nombreSeguro = escaparHtml(usuario.nombre)

    const { error: resendError } = await resend.emails.send({
      from: "OrbiShift Seguridad <onboarding@resend.dev>", // Cambiar cuando verifiques tu dominio propio
      to: email,
      subject: "Restablece tu contraseña de OrbiShift",
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; padding: 40px 20px; background-color: #f4f4f5; text-align: center;">
          <div style="max-width: 500px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
            <div style="background-color: #18181b; padding: 24px; text-align: center; border-bottom: 2px solid #10b981;">
              <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">Orbi<span style="color: #10b981;">Shift</span></h1>
            </div>
            <div style="padding: 32px 24px; text-align: left; color: #3f3f46;">
              <h2 style="font-size: 20px; font-weight: 700; color: #18181b; margin-top: 0;">Recuperación de contraseña</h2>
              <p style="font-size: 15px; line-height: 1.6; margin-bottom: 24px;">Hola <strong>${nombreSeguro}</strong>,</p>
              <p style="font-size: 15px; line-height: 1.6; margin-bottom: 32px;">Hemos recibido una solicitud para cambiar la contraseña de tu cuenta. Haz clic en el siguiente botón para crear una nueva. Por tu seguridad, este enlace expirará en 1 hora.</p>
              <div style="text-align: center; margin-bottom: 32px;">
                <a href="${enlaceRecuperacion}" style="background-color: #10b981; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 16px; display: inline-block;">Restablecer mi contraseña</a>
              </div>
              <p style="font-size: 13px; color: #71717a; line-height: 1.5; margin-bottom: 0;">Si el botón no funciona, copia y pega el siguiente enlace en tu navegador:</p>
              <p style="font-size: 13px; color: #10b981; word-break: break-all; margin-top: 4px;">${enlaceRecuperacion}</p>
            </div>
            <div style="background-color: #f4f4f5; padding: 16px; text-align: center;">
              <p style="font-size: 12px; color: #a1a1aa; margin: 0;">Si no solicitaste este cambio, puedes ignorar este correo de forma segura. Tu cuenta está protegida.</p>
            </div>
          </div>
        </div>
      `,
    })

    if (resendError) {
      await prisma.tokenRecuperacion.deleteMany({ where: { token: tokenHash } }).catch(() => {})
      console.error("Error de Resend al enviar recuperación:", resendError)
      return { error: "No fue posible enviar el correo en este momento. Intenta más tarde." }
    }

    return { success: true }
  } catch (error) {
    console.error("Error al procesar recuperación:", error)
    return { error: "Ocurrió un error en el servidor. Intenta de nuevo más tarde." }
  }
}