import { useQueries, useQuery } from '@tanstack/react-query';
import { useNostr } from '@nostrify/react';
import type { NostrEvent, NostrFilter } from '@nostrify/nostrify';

import { fetchTxDetail, nostrPubkeyToBitcoinAddress } from '@/lib/bitcoin';

/** A single verified on-chain zap, with the amount that actually paid the recipient on-chain. */
export interface OnchainZapEntry {
  /** The kind 8333 event. */
  event: NostrEvent;
  /** Bitcoin transaction id (lowercase hex). */
  txid: string;
  /**
   * Pubkey of the sender: the 8333 event author, who is only credited when
   * the transaction spends from their derived Taproot address.
   */
  senderPubkey: string;
  /** Pubkey of the recipient (from `p` tag). */
  recipientPubkey: string;
  /**
   * Verified amount in sats: the sum of tx outputs that pay the recipient's
   * derived Taproot address, capped at the sender's claim. Never the `amount`
   * tag on its own.
   */
  amountSats: number;
  /** Sender's self-reported amount (may differ from verified). */
  claimedAmountSats: number;
  /** Comment from the 8333 event content. */
  comment: string;
  /** Unix timestamp of the 8333 event. */
  createdAt: number;
  /** Whether the Bitcoin tx is confirmed on-chain. */
  confirmed: boolean;
}

/** Parse the txid from a kind 8333 event's `i` tag. Returns null if missing or malformed. */
export function extractOnchainZapTxid(event: NostrEvent): string | null {
  const iTag = event.tags.find(([n, v]) => n === 'i' && typeof v === 'string' && v.startsWith('bitcoin:tx:'));
  if (!iTag?.[1]) return null;
  const txid = iTag[1].slice('bitcoin:tx:'.length).toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(txid)) return null;
  return txid;
}

/** Parse the claimed amount (sats) from a kind 8333 event. */
export function extractOnchainZapClaimedAmount(event: NostrEvent): number {
  const tag = event.tags.find(([n]) => n === 'amount');
  if (!tag?.[1]) return 0;
  const n = parseInt(tag[1], 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Parse the recipient pubkey from a kind 8333 event (first `p` tag). */
export function extractOnchainZapRecipient(event: NostrEvent): string {
  const tag = event.tags.find(([n]) => n === 'p');
  return tag?.[1] ?? '';
}

/** Where to look for other kind 8333 events naming the same transaction. */
export interface OnchainZapSiblingSource {
  query(filters: NostrFilter[], opts?: { signal?: AbortSignal }): Promise<NostrEvent[]>;
}

/** Whether `a` claims a transaction before `b` does (earliest, then lowest id). */
function claimsFirst(a: NostrEvent, b: NostrEvent): boolean {
  return a.created_at !== b.created_at ? a.created_at < b.created_at : a.id < b.id;
}

/**
 * Verify a kind 8333 on-chain zap event against the Bitcoin blockchain.
 *
 * Returns the verified amount (sum of tx outputs paying the recipient's
 * derived Taproot address, capped at the claim) and confirmation status.
 *
 * Anyone can name any transaction in a kind 8333, so the event's author is
 * only credited as the sender when at least one of the transaction's inputs
 * spends from their derived Taproot address; otherwise the event is rejected
 * (an unattributed payment is credited to no one). And one transaction is one
 * zap: with `siblings`, every other kind 8333 naming the same txid is fetched,
 * and only the first one (by `created_at`, then id) from an author who funded
 * the transaction counts, whatever it targets.
 *
 * Returns `null` if the event is malformed, the transaction can't be fetched,
 * isn't funded by the author, is claimed first by another of the funder's
 * events, or doesn't pay the recipient — callers should discard such events.
 */
export async function verifyOnchainZap(
  event: NostrEvent,
  signal?: AbortSignal,
  siblings?: OnchainZapSiblingSource,
): Promise<OnchainZapEntry | null> {
  const txid = extractOnchainZapTxid(event);
  const recipientPubkey = extractOnchainZapRecipient(event);
  if (!txid || !recipientPubkey) return null;

  // Reject self-zaps (sender == recipient). The sender already controls the
  // destination address, so self-zaps are trivial to fabricate and contribute
  // nothing meaningful to zap totals.
  if (event.pubkey === recipientPubkey) return null;

  const recipientAddress = nostrPubkeyToBitcoinAddress(recipientPubkey);
  const senderAddress = nostrPubkeyToBitcoinAddress(event.pubkey);
  if (!recipientAddress || !senderAddress) return null;

  let detail;
  try {
    detail = await fetchTxDetail(txid);
  } catch {
    return null;
  }

  // The author must have funded the transaction, or they're claiming
  // someone else's payment as their own.
  const inputAddresses = new Set(detail.inputs.flatMap((i) => (i.address ? [i.address] : [])));
  if (!inputAddresses.has(senderAddress)) return null;

  // One transaction, one zap: if another event by someone who funded it
  // claimed it first (for this target or any other), this one is a copy.
  if (siblings) {
    let others: NostrEvent[] = [];
    try {
      const timeout = AbortSignal.timeout(5000);
      others = await siblings.query(
        [{ kinds: [8333], '#i': ['bitcoin:tx:' + txid], limit: 50 }],
        { signal: signal ? AbortSignal.any([signal, timeout]) : timeout },
      );
    } catch {
      // Relays unreachable: judge the event on its own.
    }
    for (const other of others) {
      if (other.id === event.id || other.kind !== 8333) continue;
      if (extractOnchainZapTxid(other) !== txid) continue;
      if (!claimsFirst(other, event)) continue;
      if (extractOnchainZapRecipient(other) === other.pubkey) continue;
      const otherAddress = nostrPubkeyToBitcoinAddress(other.pubkey);
      if (otherAddress && inputAddresses.has(otherAddress)) return null;
    }
  }

  const amountSats = detail.outputs
    .filter((o) => o.address === recipientAddress)
    .reduce((sum, o) => sum + o.value, 0);

  if (amountSats === 0) return null;

  const claimed = extractOnchainZapClaimedAmount(event);
  // If the sender is claiming more than the tx actually paid, cap it at the verified amount.
  const effectiveClaim = Math.min(claimed || amountSats, amountSats);

  return {
    event,
    txid,
    senderPubkey: event.pubkey,
    recipientPubkey,
    amountSats: effectiveClaim,
    claimedAmountSats: claimed,
    comment: event.content,
    createdAt: event.created_at,
    confirmed: detail.confirmed,
  };
}

/** The TanStack Query options that verify one kind 8333 event on-chain. */
function verifyOnchainZapQuery(event: NostrEvent, siblings: OnchainZapSiblingSource) {
  return {
    // Keyed by event id: the verdict depends on the event's author, txid,
    // recipient and timestamp, so two events naming the same transaction
    // must never share one.
    queryKey: ['onchain-zaps', 'verify', event.id],
    queryFn: ({ signal }: { signal: AbortSignal }) => verifyOnchainZap(event, signal, siblings),
    staleTime: 60_000,
  };
}

/**
 * Query all kind 8333 on-chain zaps targeting a specific event, then verify
 * each one on-chain. Returns only verified entries that pay the target's
 * author, one per transaction.
 */
export function useOnchainZaps(target: NostrEvent | undefined) {
  const { nostr } = useNostr();
  const isAddressable = target && target.kind >= 30000 && target.kind < 40000;
  const dTag = isAddressable
    ? target.tags.find(([n]) => n === 'd')?.[1] ?? ''
    : '';
  const aCoord = isAddressable && target ? `${target.kind}:${target.pubkey}:${dTag}` : '';

  // Step 1: fetch the raw kind 8333 events for this target
  const eventsQuery = useQuery({
    queryKey: ['onchain-zaps', 'events', target?.id ?? '', aCoord],
    queryFn: async ({ signal }) => {
      if (!target) return [] as NostrEvent[];
      const timeout = AbortSignal.timeout(5000);
      const combined = AbortSignal.any([signal, timeout]);

      const filters: Parameters<typeof nostr.query>[0] = [
        { kinds: [8333], '#e': [target.id], limit: 100 },
      ];
      if (aCoord) {
        filters.push({ kinds: [8333], '#a': [aCoord], limit: 100 });
      }

      const events = await nostr.query(filters, { signal: combined });

      // Dedupe by event id only. Which event a transaction counts for is
      // decided by verification (the first one by someone who funded it,
      // across every target), not by whoever got an event in first here:
      // anyone can publish an earlier event naming someone else's txid.
      // A zap of this event must pay its author: an `e` tag alone doesn't
      // make someone else's payment a zap of it.
      const byId = new Map<string, NostrEvent>();
      for (const e of events) {
        if (!extractOnchainZapTxid(e)) continue;
        if (extractOnchainZapRecipient(e) !== target.pubkey) continue;
        byId.set(e.id, e);
      }
      return Array.from(byId.values());
    },
    enabled: !!target,
    staleTime: 30_000,
  });

  // Step 2: verify each event on-chain (parallel, cached per event id)
  const events = eventsQuery.data ?? [];
  const verifications = useQueries({
    queries: events.map((event) => verifyOnchainZapQuery(event, nostr)),
  });

  // One entry per transaction, whatever verification made of the rest.
  const seenTxids = new Set<string>();
  const verified: OnchainZapEntry[] = verifications
    .map((v) => v.data)
    .filter((v): v is OnchainZapEntry => {
      if (!v || seenTxids.has(v.txid)) return false;
      seenTxids.add(v.txid);
      return true;
    });

  // Sort by verified amount (largest first)
  verified.sort((a, b) => b.amountSats - a.amountSats);

  const totalSats = verified.reduce((s, v) => s + v.amountSats, 0);
  const isLoading = eventsQuery.isLoading || verifications.some((v) => v.isLoading);

  return {
    zaps: verified,
    totalSats,
    count: verified.length,
    isLoading,
  };
}

/**
 * Verify a single kind 8333 event against the Bitcoin blockchain and return
 * the resulting `OnchainZapEntry`. Used by standalone surfaces (embedded
 * cards, detail page) that need to display a verified amount without doing
 * a full `#e`/`#a` fan-out.
 *
 * Returns `undefined` while loading, `null` if the event fails verification
 * (invalid tx, wrong recipient, not funded by its author, self-zap, a later
 * copy of another zap's transaction, etc.), or the entry.
 */
export function useVerifiedOnchainZap(event: NostrEvent | undefined): OnchainZapEntry | null | undefined {
  const { nostr } = useNostr();
  const isOnchain = event?.kind === 8333;

  const { data } = useQuery({
    ...(isOnchain ? verifyOnchainZapQuery(event, nostr) : {
      queryKey: ['onchain-zaps', 'verify', 'none'],
      queryFn: () => null,
    }),
    enabled: isOnchain,
  });

  if (!event) return null;
  return data;
}
