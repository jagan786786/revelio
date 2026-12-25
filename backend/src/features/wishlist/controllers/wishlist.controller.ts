/** CONTROLLER: the caller's own shortlist. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { noContent, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { removeQuery, variantParams, wishlistBody } from "../dto/wishlist.request.js";
import type { WishlistService } from "../services/wishlist.service.js";

export class WishlistController {
  constructor(private readonly service: WishlistService) {}

  /** PUT /v1/wishlist/:variantId: idempotent, one row per car and pincode */
  save = async (request: FastifyRequest, reply: FastifyReply) => {
    const { variantId } = parseOrThrow(variantParams, request.params);
    const body = parseOrThrow(wishlistBody, request.body);
    const { userId } = principalOf(request);
    return ok(reply, await this.service.save(userId, { ...body, variantId }));
  };

  /** GET /v1/wishlist */
  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const data = await this.service.list(principalOf(request).userId);
    return ok(reply, { data }, cacheControl.private);
  };

  /** DELETE /v1/wishlist/:variantId?pincode= (soft; fine if it is already gone) */
  remove = async (request: FastifyRequest, reply: FastifyReply) => {
    const { variantId } = parseOrThrow(variantParams, request.params);
    const { pincode } = parseOrThrow(removeQuery, request.query);
    await this.service.remove(principalOf(request).userId, variantId, pincode);
    return noContent(reply);
  };
}
