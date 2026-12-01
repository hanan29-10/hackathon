/**
 * BE-005 planner endpoints, mounted at /api/planner. All require Hanan's JWT
 * middleware; the user ID always comes from the token, never from the client.
 *
 *   POST /api/planner/preview   { timeZone }                       -> PreviewResponse
 *   POST /api/planner/apply     { proposalId, confirm: true, items? } -> AcceptedPlanResponse
 *   GET  /api/planner/current                                      -> AcceptedPlanResponse
 */
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { RouteModule } from '../../routes/route-module.js';
import { isValidTimeZone } from './time-zone.js';
import type { PlannerService } from './planner.service.js';

const previewBodySchema = z
  .object({
    timeZone: z.string().refine(isValidTimeZone, 'Must be a valid IANA time zone, e.g. Asia/Riyadh'),
  })
  .strict();

const applyBodySchema = z
  .object({
    proposalId: z.string().min(1).max(8_192),
    /** Explicit user approval is mandatory. */
    confirm: z.literal(true, 'Explicit confirmation (confirm: true) is required to accept a plan'),
    /** Optional echo of the previewed items; if present it must match exactly. */
    items: z
      .array(
        z.object({
          taskId: z.string().min(1),
          plannedStart: z.iso.datetime({ offset: true }),
          plannedEnd: z.iso.datetime({ offset: true }),
        }),
      )
      .max(5_000)
      .optional(),
  })
  .strict();

export interface PlannerRoutesDeps {
  service: PlannerService;
  authenticate: RequestHandler;
}

export function createPlannerRouteModule({ service, authenticate }: PlannerRoutesDeps): RouteModule {
  const router = Router();
  router.use(authenticate);

  router.post('/preview', async (req, res) => {
    const { timeZone } = previewBodySchema.parse(req.body);
    res.status(200).json(await service.preview(req.userId!, timeZone));
  });

  router.post('/apply', async (req, res) => {
    const body = applyBodySchema.parse(req.body);
    res.status(201).json(await service.apply(req.userId!, body));
  });

  router.get('/current', async (req, res) => {
    res.status(200).json(await service.current(req.userId!));
  });

  return { name: 'planner', basePath: '/planner', router };
}
