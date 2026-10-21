export {documentClock} from './document-clock.mjs';
// Explicit loopback demonstration assumptions, not production clock qualification.
// 200 ppm relative drift; capture/quantization/commit allowances include integer sampling.
export const deskBounds = Object.freeze({rate: {numerator: 200n, denominator: 1000000n}, epsilonMs: 10, epsilonNowMs: 10});
export const officeBounds = Object.freeze({rate: {numerator: 200n, denominator: 1000000n}, epsilonMs: 10});
