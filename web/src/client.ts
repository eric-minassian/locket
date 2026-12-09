import { Effect, Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { HttpApiClient } from 'effect/http-api';
import { Api } from '../../src/api.ts';

// `fetch` looked up per call: the platform's analytics agent loads `async` and wraps it (to put
// calls in the page view's trace and session), maybe after the first request, and the client's
// default would keep the `fetch` it saw first.
const pageFetch = Layer.succeed(FetchHttpClient.Fetch)((input, init) => globalThis.fetch(input, init));
const http = FetchHttpClient.layer.pipe(Layer.provide(pageFetch));

/**
 * The API client, generated from `src/api.ts`: paths, payloads, responses and
 * errors are checked against the server's definition. Requests carry the
 * platform's session cookie (same origin).
 */
export const api = HttpApiClient.make(Api, { baseUrl: window.location.origin }).pipe(Effect.provide(http));
