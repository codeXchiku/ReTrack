import { type Db, getDb } from '@/core/db';
import type { BackupProvider } from '@/core/registry/types';
import type { CardRow, Rating } from '../logic/types';

export interface ReviewRow {
  id: string;
  card_id: string;
  rating: Rating;
  reviewed_at: number;
  interval_before: number;
  interval_after: number;
}

export interface CardsBackupPayload {
  cards: CardRow[];
  reviews: ReviewRow[];
}

export type CardsValidationResult =
  | { ok: true; value: CardsBackupPayload }
  | { ok: false; reason: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isRating(value: unknown): value is Rating {
  return value === 'forgot' || value === 'hard' || value === 'easy';
}

/**
 * Validates and normalizes cards and reviews backup rows.
 * Rejects missing fields, invalid types, unknown ratings, duplicate IDs,
 * cards referencing missing subjects, and reviews referencing missing cards.
 */
export function validateCardsBackup(
  data: unknown,
  knownSubjectIds?: ReadonlySet<string>,
): CardsValidationResult {
  if (!isPlainObject(data)) {
    return { ok: false, reason: 'cards payload must be an object' };
  }
  if (!Array.isArray(data.cards)) {
    return { ok: false, reason: 'cards.cards must be an array' };
  }
  const rawReviews = data.reviews === undefined ? [] : data.reviews;
  if (!Array.isArray(rawReviews)) {
    return { ok: false, reason: 'cards.reviews must be an array' };
  }

  const seenCardIds = new Set<string>();
  const cards: CardRow[] = [];

  for (let i = 0; i < data.cards.length; i += 1) {
    const raw = data.cards[i];
    if (!isPlainObject(raw)) {
      return { ok: false, reason: `cards[${i}] must be an object` };
    }

    if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
      return { ok: false, reason: `cards[${i}].id must be a non-empty string` };
    }
    if (seenCardIds.has(raw.id)) {
      return { ok: false, reason: `duplicate card id "${raw.id}"` };
    }
    seenCardIds.add(raw.id);

    if (
      typeof raw.subject_id !== 'string' ||
      raw.subject_id.trim().length === 0
    ) {
      return {
        ok: false,
        reason: `cards[${i}].subject_id must be a non-empty string`,
      };
    }
    if (knownSubjectIds && !knownSubjectIds.has(raw.subject_id)) {
      return {
        ok: false,
        reason: `cards[${i}] references missing subject "${raw.subject_id}"`,
      };
    }

    if (typeof raw.front !== 'string' || raw.front.trim().length === 0) {
      return {
        ok: false,
        reason: `cards[${i}].front must be a non-empty string`,
      };
    }
    if (typeof raw.back !== 'string' || raw.back.trim().length === 0) {
      return {
        ok: false,
        reason: `cards[${i}].back must be a non-empty string`,
      };
    }

    const ease = raw.ease === undefined ? 2.5 : raw.ease;
    if (typeof ease !== 'number' || !Number.isFinite(ease) || ease <= 0) {
      return {
        ok: false,
        reason: `cards[${i}].ease must be a positive finite number`,
      };
    }

    const intervalDays = raw.interval_days === undefined ? 0 : raw.interval_days;
    if (!isNonNegInt(intervalDays)) {
      return {
        ok: false,
        reason: `cards[${i}].interval_days must be a non-negative integer`,
      };
    }

    const reps = raw.reps === undefined ? 0 : raw.reps;
    if (!isNonNegInt(reps)) {
      return {
        ok: false,
        reason: `cards[${i}].reps must be a non-negative integer`,
      };
    }

    const lapses = raw.lapses === undefined ? 0 : raw.lapses;
    if (!isNonNegInt(lapses)) {
      return {
        ok: false,
        reason: `cards[${i}].lapses must be a non-negative integer`,
      };
    }

    if (!isNonNegInt(raw.due_at)) {
      return {
        ok: false,
        reason: `cards[${i}].due_at must be a non-negative integer`,
      };
    }

    let introducedAt: number | null = null;
    if (raw.introduced_at !== undefined && raw.introduced_at !== null) {
      if (!isNonNegInt(raw.introduced_at)) {
        return {
          ok: false,
          reason: `cards[${i}].introduced_at must be null or non-negative integer`,
        };
      }
      introducedAt = raw.introduced_at;
    }

    let lastReviewedAt: number | null = null;
    if (raw.last_reviewed_at !== undefined && raw.last_reviewed_at !== null) {
      if (!isNonNegInt(raw.last_reviewed_at)) {
        return {
          ok: false,
          reason: `cards[${i}].last_reviewed_at must be null or non-negative integer`,
        };
      }
      lastReviewedAt = raw.last_reviewed_at;
    }

    if (!isNonNegInt(raw.created_at)) {
      return {
        ok: false,
        reason: `cards[${i}].created_at must be a non-negative integer`,
      };
    }
    if (!isNonNegInt(raw.updated_at)) {
      return {
        ok: false,
        reason: `cards[${i}].updated_at must be a non-negative integer`,
      };
    }

    cards.push({
      id: raw.id,
      subject_id: raw.subject_id,
      front: raw.front,
      back: raw.back,
      ease,
      interval_days: intervalDays,
      reps,
      lapses,
      due_at: raw.due_at,
      introduced_at: introducedAt,
      last_reviewed_at: lastReviewedAt,
      created_at: raw.created_at,
      updated_at: raw.updated_at,
    });
  }

  const seenReviewIds = new Set<string>();
  const reviews: ReviewRow[] = [];

  for (let i = 0; i < rawReviews.length; i += 1) {
    const raw = rawReviews[i];
    if (!isPlainObject(raw)) {
      return { ok: false, reason: `reviews[${i}] must be an object` };
    }

    if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
      return { ok: false, reason: `reviews[${i}].id must be a non-empty string` };
    }
    if (seenReviewIds.has(raw.id)) {
      return { ok: false, reason: `duplicate review id "${raw.id}"` };
    }
    seenReviewIds.add(raw.id);

    if (typeof raw.card_id !== 'string' || !seenCardIds.has(raw.card_id)) {
      return {
        ok: false,
        reason: `reviews[${i}].card_id references missing card`,
      };
    }
    if (!isRating(raw.rating)) {
      return { ok: false, reason: `reviews[${i}].rating is invalid` };
    }
    if (!isNonNegInt(raw.reviewed_at)) {
      return {
        ok: false,
        reason: `reviews[${i}].reviewed_at must be a non-negative integer`,
      };
    }
    if (!isNonNegInt(raw.interval_before)) {
      return {
        ok: false,
        reason: `reviews[${i}].interval_before must be a non-negative integer`,
      };
    }
    if (!isNonNegInt(raw.interval_after)) {
      return {
        ok: false,
        reason: `reviews[${i}].interval_after must be a non-negative integer`,
      };
    }

    reviews.push({
      id: raw.id,
      card_id: raw.card_id,
      rating: raw.rating,
      reviewed_at: raw.reviewed_at,
      interval_before: raw.interval_before,
      interval_after: raw.interval_after,
    });
  }

  return { ok: true, value: { cards, reviews } };
}

export const cardsBackupProvider: BackupProvider = {
  id: 'cards',
  order: 30,

  async export(): Promise<CardsBackupPayload> {
    const db = getDb();
    const cards = await db.query<CardRow>(
      `SELECT id, subject_id, front, back, ease, interval_days, reps, lapses, due_at, introduced_at, last_reviewed_at, created_at, updated_at
       FROM cards
       ORDER BY created_at ASC, id ASC;`,
    );
    const reviews = await db.query<ReviewRow>(
      `SELECT id, card_id, rating, reviewed_at, interval_before, interval_after
       FROM reviews
       ORDER BY reviewed_at ASC, id ASC;`,
    );
    return { cards, reviews };
  },

  async clear(db: Db): Promise<void> {
    await db.exec('DELETE FROM reviews;');
    await db.exec('DELETE FROM cards;');
  },

  async import(data: unknown, db: Db): Promise<void> {
    const subjectRows = await db.query<{ id: string }>('SELECT id FROM subjects;');
    const knownSubjectIds = new Set(subjectRows.map(r => r.id));
    const validated = validateCardsBackup(data, knownSubjectIds);
    if (!validated.ok) {
      throw new Error(`Invalid cards backup data: ${validated.reason}`);
    }

    for (const card of validated.value.cards) {
      await db.exec(
        `INSERT INTO cards (
          id, subject_id, front, back, ease, interval_days, reps, lapses, due_at, introduced_at, last_reviewed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          card.id,
          card.subject_id,
          card.front,
          card.back,
          card.ease,
          card.interval_days,
          card.reps,
          card.lapses,
          card.due_at,
          card.introduced_at,
          card.last_reviewed_at,
          card.created_at,
          card.updated_at,
        ],
      );
    }

    for (const review of validated.value.reviews) {
      await db.exec(
        `INSERT INTO reviews (
          id, card_id, rating, reviewed_at, interval_before, interval_after
        ) VALUES (?, ?, ?, ?, ?, ?);`,
        [
          review.id,
          review.card_id,
          review.rating,
          review.reviewed_at,
          review.interval_before,
          review.interval_after,
        ],
      );
    }
  },
};
