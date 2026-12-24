import type { FastifyReply, FastifyRequest } from "fastify";
import { importBody } from "../../../shared/database/import-rows.js";
import { cacheControl } from "../../../shared/http/cache.js";
import { created, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { paise } from "../../../shared/utils/money.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { toPriceRecordJson, toPublishedPriceJson } from "../dto/price.response.js";
import {
  correctPriceBody,
  newExShowroomPriceBody,
  priceIdParams,
  priceListQuery,
  withdrawBody,
} from "../dto/price.request.js";
import type { PriceRecordService } from "../services/price-record.service.js";
import type { PublishPrice } from "../services/publish-price.use-case.js";

export class PriceController {
  constructor(
    private readonly publish: PublishPrice,
    private readonly records: PriceRecordService,
  ) {}
  /** POST /v1/admin/ex-showroom-prices (admin) */
  publishExShowroomPrice = async (request: FastifyRequest, reply: FastifyReply) => {
    const { confirmUnusual, reviewedWarning, amountPaise, ...body } = parseOrThrow(
      newExShowroomPriceBody,
      request.body,
    );
    const { userId } = principalOf(request);

    const published = await this.publish.execute(
      { ...body, amount: paise(amountPaise), createdBy: userId },
      { confirmUnusual, reviewedWarning },
    );
    request.log.info(
      { priceId: published.id, variantId: published.variantId, userId },
      "published ex-showroom price",
    );

    return created(reply, toPublishedPriceJson(published));
  };

  /** GET /v1/admin/ex-showroom-prices: every version, newest first */
  listPrices = async (request: FastifyRequest, reply: FastifyReply) => {
    const { variantId, stateCode, after } = parseOrThrow(priceListQuery, request.query);
    const page = await this.records.list(
      { variantId: variantId ?? null, stateCode: stateCode ?? null },
      after ?? null,
    );
    return ok(
      reply,
      { data: page.items.map(toPriceRecordJson), nextAfter: page.nextAfter },
      cacheControl.private,
    );
  };

  /** POST /v1/admin/ex-showroom-prices/:priceId/correct */
  correctPrice = async (request: FastifyRequest, reply: FastifyReply) => {
    const { priceId } = parseOrThrow(priceIdParams, request.params);
    const { amountPaise, ...body } = parseOrThrow(correctPriceBody, request.body);
    const { userId } = principalOf(request);
    return created(
      reply,
      await this.records.correct(priceId, { ...body, amount: paise(amountPaise), by: userId }),
    );
  };

  /** POST /v1/admin/imports/ex-showroom-prices { rows, save, confirmUnusual } */
  importPrices = async (request: FastifyRequest, reply: FastifyReply) => {
    const { rows, ...options } = parseOrThrow(importBody, request.body);
    const { userId } = principalOf(request);
    return ok(reply, await this.records.import(rows, { ...options, by: userId }));
  };

  /** POST /v1/admin/ex-showroom-prices/:priceId/withdraw */
  withdrawPrice = async (request: FastifyRequest, reply: FastifyReply) => {
    const { priceId } = parseOrThrow(priceIdParams, request.params);
    const { reason } = parseOrThrow(withdrawBody, request.body);
    return ok(reply, await this.records.withdraw(priceId, reason, principalOf(request).userId));
  };
}
