import type { FastifyReply, FastifyRequest } from "fastify";

export async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  try {
    const payload = await req.jwtVerify<{ sub: string; email: string }>();
    req.user = { id: payload.sub, email: payload.email };
  } catch {
    return reply.status(401).send({ error: "Não autenticado" });
  }
}

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string; email: string };
    user: { id: string; email: string };
  }
}

declare module "fastify" {
  interface FastifyRequest {
    user: { id: string; email: string };
  }
}
