// Browser composition of unchanged installed Wire, JOSE, Noble and RFC 8785 implementations.
import {qualifyDefinition} from './application.mjs';
import Security from './vendor/Security.mjs';
import WebCrypto from './vendor/Runtime/WebCrypto.mjs';
import {decodeLogical, encodeLogical} from './vendor/Codec.mjs';
import Raw from './vendor/Internal/Raw.mjs';
import Logical from './vendor/Internal/Logical.mjs';
import * as json from './vendor/Internal/Json.mjs';
import * as jose from './vendor/jose/index.js';
import {ed25519} from './vendor/curves/ed25519.js';
import jcs from './vendor/canonicalize.js';
export {checkHandshakeContext, checkSessionContext, advanceReplay, allocateSequence, deskTime, officeTime, checkCommunicationContext} from './vendor/Rules.mjs';
const raw = new Raw();
// Application-selected Definition support; Gate validates independently.
const logical = Logical({json, qualifier: qualifyDefinition});
export const security = Security({crypto: WebCrypto({webCrypto: globalThis.crypto, jose, ed25519}),
    decodeLogical: decodeLogical({raw, logical}), encodeLogical: encodeLogical({logical, json}), raw, logical, jcs});
export const limits = Object.freeze({maxBytes: 65536, maxDepth: 24, maxTokens: 8192});

// Decode a bounded, strictly qualified proposal. This does not authenticate it.
// Core independently verifies the signature, retained key and handshake context.
export async function helloProposal(compact) {
    if (typeof compact !== 'string' || compact.length > limits.maxBytes ||
        !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(compact)) throw Error('Invalid Hello framing');
    const part = compact.split('.')[1];
    const bytes = Uint8Array.from(atob(part.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
    const proposal = decodeLogical({raw, logical})({bytes, limits});
    if (proposal.kind !== 'session.hello') throw Error('Expected signed Hello proposal');
    return proposal;
}
