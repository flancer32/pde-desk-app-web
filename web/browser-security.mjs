// Browser composition of unchanged installed Wire, JOSE, Noble and RFC 8785 implementations.
import {qualifyEcho} from './echo-definition.mjs';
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
// Deliberately fixed Echo-only browser Definition support; Gate validates independently.
const logical = Logical({json, qualifier: qualifyEcho});
export const security = Security({crypto: WebCrypto({webCrypto: globalThis.crypto, jose, ed25519}),
    decodeLogical: decodeLogical({raw, logical}), encodeLogical: encodeLogical({logical, json}), raw, logical, jcs});
export const limits = Object.freeze({maxBytes: 65536, maxDepth: 24, maxTokens: 8192});
