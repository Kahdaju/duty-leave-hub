import { useState, useMemo, useEffect, useCallback } from 'react';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useAuthor } from '@/hooks/useAuthor';
import { useAppContext } from '@/hooks/useAppContext';
import { useToast } from '@/hooks/useToast';
import { useNWC } from '@/hooks/useNWCContext';
import type { NWCConnection } from '@/hooks/useNWC';
import { nip57 } from 'nostr-tools';
import type { Event } from 'nostr-tools';
import type { WebLNProvider } from '@webbtc/webln-types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNostr } from '@nostrify/react';
import type { NostrEvent } from '@nostrify/nostrify';
import { assertInvoiceAmount, invoiceCommitsTo } from '@/lib/bolt11';
import { resolveLnurlPay, type LnurlPayParams } from '@/lib/lnurlPay';
import { isZapReceiptFrom, zapReceiptAmountMsat } from '@/lib/zapReceipt';

export function useZaps(
  target: Event | Event[],
  webln: WebLNProvider | null,
  _nwcConnection: NWCConnection | null,
  onZapSuccess?: () => void
) {
  const { nostr } = useNostr();
  const { toast } = useToast();
  const { user } = useCurrentUser();
  const { config } = useAppContext();
  const queryClient = useQueryClient();

  // Handle the case where an empty array is passed (from ZapButton when external data is provided)
  const actualTarget = Array.isArray(target) ? (target.length > 0 ? target[0] : null) : target;

  const author = useAuthor(actualTarget?.pubkey);
  const { sendPayment, getActiveConnection } = useNWC();
  const [isZapping, setIsZapping] = useState(false);
  const [invoice, setInvoice] = useState<string | null>(null);

  // Cleanup state when component unmounts
  useEffect(() => {
    return () => {
      setIsZapping(false);
      setInvoice(null);
    };
  }, []);

  const { data: zapEvents, ...query } = useQuery<NostrEvent[], Error>({
    queryKey: ['nostr', 'zaps', actualTarget?.id],
    staleTime: 30000, // 30 seconds
    refetchInterval: (query) => {
      // Only refetch if the query is currently being observed (component is mounted)
      return query.getObserversCount() > 0 ? 60000 : false;
    },
    queryFn: async () => {
      if (!actualTarget) return [];

      const signal = AbortSignal.timeout(5000);

      // Query for zap receipts for this specific event
      if (actualTarget.kind >= 30000 && actualTarget.kind < 40000) {
        // Addressable event
        const identifier = actualTarget.tags.find((t) => t[0] === 'd')?.[1] || '';
        const events = await nostr.query([{
          kinds: [9735],
          '#a': [`${actualTarget.kind}:${actualTarget.pubkey}:${identifier}`],
        }], { signal });
        return events;
      } else {
        // Regular event
        const events = await nostr.query([{
          kinds: [9735],
          '#e': [actualTarget.id],
        }], { signal });
        return events;
      }
    },
    enabled: !!actualTarget?.id,
  });

  // The pubkey the recipient's LNURL-pay endpoint signs zap receipts with
  // (NIP-57). Anyone can publish a kind 9735, so only receipts signed by this
  // key count; without one (no lightning address, no zap support, or the
  // endpoint is unreachable) no receipt can be checked, and none counts.
  const lud06 = author.data?.metadata?.lud06;
  const lud16 = author.data?.metadata?.lud16;
  const { data: zapperPubkey, isLoading: isZapperLoading } = useQuery<string | null>({
    queryKey: ['nostr', 'zapper', lud06 ?? '', lud16 ?? ''],
    queryFn: async ({ signal }) => {
      try {
        const params = await resolveLnurlPay({ lud06, lud16 }, AbortSignal.any([signal, AbortSignal.timeout(5000)]));
        const pubkey = params.allowsNostr ? params.nostrPubkey?.toLowerCase() : undefined;
        return pubkey && /^[0-9a-f]{64}$/.test(pubkey) ? pubkey : null;
      } catch {
        return null;
      }
    },
    enabled: !!(lud06 || lud16),
    staleTime: 5 * 60_000,
  });

  // Keep genuine receipts only, and count each one by its invoice's amount.
  const { zapCount, totalSats, zaps } = useMemo(() => {
    if (!zapEvents || !Array.isArray(zapEvents) || !actualTarget) {
      return { zapCount: 0, totalSats: 0, zaps: [] };
    }

    // The receipt's own `amount` tag is written by whoever signed it, so the
    // amount is the bolt11 invoice's, which isValidZapReceipt checks against
    // the zap request in its description.
    const genuine = zapEvents.filter((zap) => isZapReceiptFrom(zap, actualTarget.pubkey, zapperPubkey));
    const sats = genuine.reduce((sum, zap) => sum + Math.floor(zapReceiptAmountMsat(zap) / 1000), 0);

    return { zapCount: genuine.length, totalSats: sats, zaps: genuine };
  }, [zapEvents, actualTarget, zapperPubkey]);

  const zap = async (amount: number, comment: string) => {
    if (amount <= 0) {
      return;
    }

    setIsZapping(true);
    setInvoice(null); // Clear any previous invoice at the start

    if (!user) {
      toast({
        title: 'Login required',
        description: 'You must be logged in to send a zap.',
        variant: 'destructive',
      });
      setIsZapping(false);
      return;
    }

    if (!actualTarget) {
      toast({
        title: 'Event not found',
        description: 'Could not find the event to zap.',
        variant: 'destructive',
      });
      setIsZapping(false);
      return;
    }

    try {
      if (!author.data || !author.data?.metadata || !author.data?.event ) {
        toast({
          title: 'Author not found',
          description: 'Could not find the author of this item.',
          variant: 'destructive',
        });
        setIsZapping(false);
        return;
      }

      const { lud06, lud16 } = author.data.metadata;
      if (!lud06 && !lud16) {
        toast({
          title: 'Lightning address not found',
          description: 'The author does not have a lightning address configured.',
          variant: 'destructive',
        });
        setIsZapping(false);
        return;
      }

      // Resolve the recipient's LNURL-pay endpoint. `nip57.getZapEndpoint`
      // returns only the callback URL and discards the `minSendable` /
      // `maxSendable` bounds and the `metadata` string needed to check that
      // the invoice we get back is the one we asked for.
      let lnurlParams: LnurlPayParams;
      try {
        lnurlParams = await resolveLnurlPay({ lud06, lud16 });
      } catch (endpointError) {
        toast({
          title: 'Zap endpoint not found',
          description: endpointError instanceof Error
            ? endpointError.message
            : 'Could not find a zap endpoint for the author.',
          variant: 'destructive',
        });
        setIsZapping(false);
        return;
      }

      if (!lnurlParams.allowsNostr || !lnurlParams.nostrPubkey) {
        toast({
          title: 'Zaps not supported',
          description: "This author's lightning address does not support zaps.",
          variant: 'destructive',
        });
        setIsZapping(false);
        return;
      }

      const zapAmount = amount * 1000; // convert to millisats

      // The endpoint advertises what it will accept; asking for anything
      // outside that range can only produce an invoice we'd have to reject.
      if (zapAmount < lnurlParams.minSendable || zapAmount > lnurlParams.maxSendable) {
        toast({
          title: 'Amount out of range',
          description:
            `This lightning address accepts between ${Math.ceil(lnurlParams.minSendable / 1000)} and ` +
            `${Math.floor(lnurlParams.maxSendable / 1000)} sats.`,
          variant: 'destructive',
        });
        setIsZapping(false);
        return;
      }

      const zapRequest = nip57.makeZapRequest({
        // The event itself: nip57 tags it with `p` (its author), `e`, `k`,
        // and `a` for a replaceable or addressable event.
        event: actualTarget,
        amount: zapAmount,
        relays: config.relayMetadata.relays.map(r => r.url),
        comment
      });

      // Sign the zap request (but don't publish to relays - only send to LNURL endpoint)
      if (!user.signer) {
        throw new Error('No signer available');
      }
      const signedZapRequest = await user.signer.signEvent(zapRequest);
      const zapRequestJson = JSON.stringify(signedZapRequest);

      try {
        // Build the query with URLSearchParams: `encodeURI` leaves `&`, `+`
        // and `#` alone, so a comment containing any of them corrupted the
        // request.
        const zapUrl = new URL(lnurlParams.callback);
        zapUrl.searchParams.set('amount', String(zapAmount));
        zapUrl.searchParams.set('nostr', zapRequestJson);

        const res = await fetch(zapUrl.toString());
            const responseData = await res.json();

            if (!res.ok) {
              throw new Error(`HTTP ${res.status}: ${responseData.reason || 'Unknown error'}`);
            }

            const newInvoice = responseData.pr;
            if (!newInvoice || typeof newInvoice !== 'string') {
              throw new Error('Lightning service did not return a valid invoice');
            }

            // The endpoint that produced this invoice is chosen by the
            // recipient, so the invoice is not trusted: decode it and require
            // that it charges exactly what the user approved. Without this the
            // recipient — not the sender — decides how much the sender pays,
            // and nothing downstream ever reads the invoice. Throwing here
            // aborts before any wallet is touched, on every payment path.
            const decodedInvoice = assertInvoiceAmount(newInvoice, zapAmount);

            // LUD-06 binds the invoice to the endpoint's `metadata`; NIP-57
            // binds it to the zap request instead. Either is fine, anything
            // else means the invoice was not issued for this request.
            if (!invoiceCommitsTo(decodedInvoice, [zapRequestJson, lnurlParams.metadata])) {
              throw new Error('Lightning service returned an invoice for a different request. Payment cancelled.');
            }

            // Get the current active NWC connection dynamically
            const currentNWCConnection = getActiveConnection();

            // Try NWC first if available and properly connected
            if (currentNWCConnection && currentNWCConnection.connectionString && currentNWCConnection.isConnected) {
              try {
                await sendPayment(currentNWCConnection, newInvoice, zapAmount);

                // Clear states immediately on success
                setIsZapping(false);
                setInvoice(null);

                toast({
                  title: 'Zap successful!',
                  description: `You sent ${amount} sats via NWC to the author.`,
                });

                // Invalidate zap queries to refresh counts
                queryClient.invalidateQueries({ queryKey: ['nostr', 'zaps'] });

                // Close dialog last to ensure clean state
                onZapSuccess?.();
                return;
              } catch (nwcError) {
                console.error('NWC payment failed, falling back:', nwcError);

                // Show specific NWC error to user for debugging
                const errorMessage = nwcError instanceof Error ? nwcError.message : 'Unknown NWC error';
                toast({
                  title: 'NWC payment failed',
                  description: `${errorMessage}. Falling back to other payment methods...`,
                  variant: 'destructive',
                });
              }
            }

            if (webln) {  // Try WebLN next
              try {
                // For native WebLN, we may need to enable it first
                let webLnProvider = webln;
                if (webln.enable && typeof webln.enable === 'function') {
                  const enabledProvider = await webln.enable();
                  // Some implementations return the provider, others return void
                  // Cast to WebLNProvider to handle both cases
                  const provider = enabledProvider as WebLNProvider | undefined;
                  if (provider) {
                    webLnProvider = provider;
                  }
                }

                await webLnProvider.sendPayment(newInvoice);

                // Clear states immediately on success
                setIsZapping(false);
                setInvoice(null);

                toast({
                  title: 'Zap successful!',
                  description: `You sent ${amount} sats to the author.`,
                });

                // Invalidate zap queries to refresh counts
                queryClient.invalidateQueries({ queryKey: ['nostr', 'zaps'] });

                // Close dialog last to ensure clean state
                onZapSuccess?.();
              } catch (weblnError) {
                console.error('WebLN payment failed, falling back:', weblnError);

                // Show specific WebLN error to user for debugging
                const errorMessage = weblnError instanceof Error ? weblnError.message : 'Unknown WebLN error';
                toast({
                  title: 'WebLN payment failed',
                  description: `${errorMessage}. Falling back to other payment methods...`,
                  variant: 'destructive',
                });

                setInvoice(newInvoice);
                setIsZapping(false);
              }
            } else { // Default - show QR code and manual Lightning URI
              setInvoice(newInvoice);
              setIsZapping(false);
            }
          } catch (err) {
            console.error('Zap error:', err);
            toast({
              title: 'Zap failed',
              description: (err as Error).message,
              variant: 'destructive',
            });
            setIsZapping(false);
          }
    } catch (err) {
      console.error('Zap error:', err);
      toast({
        title: 'Zap failed',
        description: (err as Error).message,
        variant: 'destructive',
      });
      setIsZapping(false);
    }
  };

  const resetInvoice = useCallback(() => {
    setInvoice(null);
  }, []);

  return {
    zaps,
    zapCount,
    totalSats,
    ...query,
    // Still finding out who may sign the recipient's receipts.
    isLoading: query.isLoading || author.isLoading || isZapperLoading,
    zap,
    isZapping,
    invoice,
    setInvoice,
    resetInvoice,
  };
}
