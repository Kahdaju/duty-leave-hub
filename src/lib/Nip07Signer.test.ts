import { afterEach, describe, expect, it } from 'vitest';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools';

import { Nip07Signer } from './Nip07Signer';

/** An extension without getSigner, signing as whichever key is selected in it. */
function installExtension(sk: Uint8Array) {
  Object.defineProperty(window, 'nostr', {
    configurable: true,
    value: {
      getPublicKey: async () => getPublicKey(sk),
      signEvent: async (t: Parameters<typeof finalizeEvent>[0]) => finalizeEvent(t, sk),
    },
  });
}

const template = { kind: 1, content: 'hi', tags: [], created_at: 1 };

describe('Nip07Signer', () => {
  afterEach(() => {
    Reflect.deleteProperty(window, 'nostr');
  });

  it("signs as the login's account", async () => {
    const sk = generateSecretKey();
    installExtension(sk);
    const signer = new Nip07Signer({ pubkey: getPublicKey(sk) });
    await expect(signer.signEvent(template)).resolves.toMatchObject({ pubkey: getPublicKey(sk) });
  });

  it('rejects an event the extension signed as another account', async () => {
    installExtension(generateSecretKey());
    const signer = new Nip07Signer({ pubkey: getPublicKey(generateSecretKey()) });
    await expect(signer.signEvent(template)).rejects.toThrow('signed as a different account');
  });
});
