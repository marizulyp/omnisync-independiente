import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        email: { label: "Correo", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      authorize: async (credentials) => {
        const email =
          typeof credentials?.email === "string"
            ? credentials.email.trim().toLowerCase()
            : ""
        const password =
          typeof credentials?.password === "string" ? credentials.password : ""

        if (!email || !password || password.length > 72) return null

        const usuario = await prisma.usuario.findUnique({
          where: { email },
          include: { negocio: true },
        })

        if (!usuario || !usuario.activo || !usuario.negocio) return null

        const passwordValida = await bcrypt.compare(password, usuario.passwordHash)
        if (!passwordValida) return null

        return {
          id: usuario.id,
          email: usuario.email,
          name: usuario.nombre,
          rol: usuario.rol,
          negocioId: usuario.negocioId,
          tipoNegocio: usuario.negocio.tipoNegocio,
          modulosActivos: usuario.negocio.modulosActivos,
        }
      },
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 12, // 12 horas
  },
  pages: {
    signIn: "/login",
  },
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.rol = user.rol
        token.negocioId = user.negocioId
        token.tipoNegocio = user.tipoNegocio
        token.modulosActivos = user.modulosActivos
      }
      return token
    },
    session({ session, token }) {
      session.user.id = token.id as string
      session.user.rol = token.rol as import("@/generated/prisma/client").Rol
      session.user.negocioId = token.negocioId as string
      session.user.tipoNegocio = token.tipoNegocio as string
      session.user.modulosActivos = token.modulosActivos as string[]
      return session
    },
  },
})