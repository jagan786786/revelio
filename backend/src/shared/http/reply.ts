/**
 * Reusable response helpers, so every controller replies the same way:
 *
 *   return ok(reply, body, cacheControl.public);
 *   return created(reply, body);
 */
import type { FastifyReply } from "fastify";
import { cacheControl } from "./cache.js";

/** 200 with a body and a Cache-Control value (default: never cached). */
export function ok(reply: FastifyReply, body: unknown, cache: string = cacheControl.noStore) {
  return reply.status(200).header("cache-control", cache).send(body);
}

/** 201 for something just created. Never cached. */
export function created(reply: FastifyReply, body: unknown) {
  return reply.status(201).header("cache-control", cacheControl.noStore).send(body);
}

/** 204: done, nothing to return (a delete). Never cached. */
export function noContent(reply: FastifyReply) {
  return reply.status(204).header("cache-control", cacheControl.noStore).send();
}
