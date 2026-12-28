/**
 * Checks for NIP-57 zap receipts (kind 9735).
 *
 * Anyone can sign a kind 9735 with any tags, including an `amount` or a
 * `bolt11` of their choosing, so a receipt is only worth counting when it is
 * signed by the `nostrPubkey` the recipient's LNURL-pay endpoint advertises
 * (see {@link isZapReceiptFrom}) and is internally consistent
 * (see {@link isValidZapReceipt}). Its amount comes from its `bolt11` invoice
 * ({@link zapReceiptAmountMsat}), never from a tag on the receipt.
 */
import { verifyEvent } from 'nostr-tools';
import type { NostrEvent } from '@nostrify/nostrify';

import { decodeBolt11 } from '@/lib/bolt11';

const HEX_ID = /^[0-9a-f]{64}$/;

function tagValue(tags: string[][], name: string): string | undefined {
  return tags.find(([n]) => n === name)?.[1];
}

/** The kind 9734 zap request a receipt embeds in its `description`, if it is a validly signed one. */
export function zapReceiptRequest(receipt: NostrEvent): NostrEvent | undefined {
  const description = tagValue(receipt.tags, 'description');
  if (!description) return undefined;
  let request: NostrEvent;
  try {
    request = JSON.parse(description);
  } catch {
    return undefined;
  }
  if (!request || typeof request !== 'object' || request.kind !== 9734) return undefined;
  if (!Array.isArray(request.tags) || typeof request.pubkey !== 'string' || !HEX_ID.test(request.pubkey)) return undefined;
  try {
    return verifyEvent(request) ? request : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The amount a zap receipt is for, in millisats: the amount of its `bolt11`
 * invoice. Returns 0 if the invoice is missing, malformed or amountless. The
 * receipt's own `amount` tag, if any, is never read.
 */
export function zapReceiptAmountMsat(receipt: NostrEvent): number {
  const bolt11 = tagValue(receipt.tags, 'bolt11');
  if (!bolt11) return 0;
  try {
    return decodeBolt11(bolt11).amountMsat ?? 0;
  } catch {
    return 0;
  }
}

/**
 * Whether a kind 9735 receipt is internally consistent (NIP-57 Appendix F):
 *
 * - its `description` is a validly signed kind 9734 zap request;
 * - its `bolt11` invoice has an amount, equal to the request's `amount` tag
 *   when the request has one;
 * - its `p` tag matches the request's, and its `e`, `a` and `P` tags, when
 *   present, match the request's targets and author.
 *
 * This doesn't say who issued the receipt: check {@link isZapReceiptFrom} too.
 */
export function isValidZapReceipt(receipt: NostrEvent): boolean {
  if (receipt.kind !== 9735) return false;

  const request = zapReceiptRequest(receipt);
  if (!request) return false;

  const amountMsat = zapReceiptAmountMsat(receipt);
  if (!amountMsat) return false;
  const requested = tagValue(request.tags, 'amount');
  if (requested !== undefined && Number(requested) !== amountMsat) return false;

  const sender = tagValue(receipt.tags, 'P');
  if (sender !== undefined && sender !== request.pubkey) return false;

  const recipient = tagValue(request.tags, 'p');
  if (!recipient || tagValue(receipt.tags, 'p') !== recipient) return false;

  // The receipt is found by its `e` / `a` tag, so each must be the request's.
  for (const name of ['e', 'a']) {
    const target = tagValue(receipt.tags, name);
    if (target !== undefined && target !== tagValue(request.tags, name)) return false;
  }

  return true;
}

/**
 * Whether a receipt is a genuine zap of `recipient`: internally consistent,
 * paying them, and signed by `zapperPubkey`, the `nostrPubkey` their LNURL-pay
 * endpoint advertises. With no zapper pubkey (no lightning address, an
 * endpoint that doesn't support zaps, or one that can't be reached) nothing
 * can be checked, so nothing counts.
 */
export function isZapReceiptFrom(receipt: NostrEvent, recipient: string, zapperPubkey: string | null | undefined): boolean {
  if (!zapperPubkey || receipt.pubkey !== zapperPubkey) return false;
  if (tagValue(receipt.tags, 'p') !== recipient) return false;
  return isValidZapReceipt(receipt);
}
