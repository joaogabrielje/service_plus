import { withAuth } from "next-auth/middleware"

// Páginas que exigem login. As rotas da API checam a sessão em cada handler.
export default withAuth({
  pages: { signIn: "/auth/login" },
})

export const config = {
  matcher: ["/dashboard/:path*", "/external/:path*", "/external", "/painel"],
}
