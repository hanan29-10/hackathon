/**
 * Signed planner proposals (BE-005).
 *
 * A preview returns an opaque proposal ID: a JWT signed with a key DERIVED from
 * JWT_SECRET (HMAC with a fixed label), so it can never be accepted as a login
 * token and a login token can never be accepted as a proposal.
 *
 * The token stores no schedule the client could edit. It pins the inputs that
 * produced the preview (user, clock, time zone, a fingerprint of the user's
 * tasks/availability/latest plan version) and a hash of the resulting items.
 * Apply re-runs the deterministic engine with those inputs on CURRENT data and
 * accepts only if everything matches, so client-side changes or stale data
 * are always rejected. No extra database table is needed.
 */
import { createHash, createHmac } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { AppError } from '../../shared/errors.js';
import { getJwtSecret } from '../auth/auth.service.js';

const AUDIENCE = 'taskflow:planner-proposal';
const KEY_LABEL = 'taskflow:planner-proposal:v1';
export const PROPOSAL_TTL_SECONDS = 15 * 60;

export interface ProposalClaims {
  /** Owner (JWT subject). */
  sub: string;
  /** Engine clock used for the preview (ISO). */
  now: string;
  timeZone: string;
  /** Latest accepted plan version when the preview was made (0 = none). */
  base: number;
  /** Fingerprint of the planning inputs. */
  fp: string;
  /** Hash of the proposed plan items. */
  ph: string;
}

function proposalKey(): Buffer {
  return createHmac('sha256', getJwtSecret()).update(KEY_LABEL).digest();
}

export function sha256(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export function signProposal(claims: ProposalClaims, issuedAtSeconds: number): { token: string; expiresAt: string } {
  const { sub, ...rest } = claims;
  const token = jwt.sign({ ...rest, iat: issuedAtSeconds }, proposalKey(), {
    algorithm: 'HS256',
    audience: AUDIENCE,
    subject: sub,
    expiresIn: PROPOSAL_TTL_SECONDS,
  });
  return { token, expiresAt: new Date((issuedAtSeconds + PROPOSAL_TTL_SECONDS) * 1000).toISOString() };
}

/** Verifies signature, audience, expiry and owner. Throws an AppError describing the failure. */
export function verifyProposal(token: string, userId: string, nowSeconds: number): ProposalClaims {
  let payload: jwt.JwtPayload | string;
  try {
    payload = jwt.verify(token, proposalKey(), {
      algorithms: ['HS256'],
      audience: AUDIENCE,
      clockTimestamp: nowSeconds,
    });
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new AppError(409, 'PROPOSAL_EXPIRED', 'This plan preview has expired. Generate a new preview.');
    }
    throw new AppError(400, 'PROPOSAL_INVALID', 'The plan proposal is invalid or was modified.');
  }
  if (
    typeof payload === 'string' ||
    typeof payload.sub !== 'string' ||
    typeof payload.now !== 'string' ||
    typeof payload.timeZone !== 'string' ||
    typeof payload.base !== 'number' ||
    typeof payload.fp !== 'string' ||
    typeof payload.ph !== 'string'
  ) {
    throw new AppError(400, 'PROPOSAL_INVALID', 'The plan proposal is invalid or was modified.');
  }
  if (payload.sub !== userId) {
    throw new AppError(403, 'PROPOSAL_NOT_OWNED', 'This plan proposal belongs to another user.');
  }
  return {
    sub: payload.sub,
    now: payload.now,
    timeZone: payload.timeZone,
    base: payload.base,
    fp: payload.fp,
    ph: payload.ph,
  };
}
