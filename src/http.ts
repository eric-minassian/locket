import { AppInfo, Auth, CurrentUser } from '@ericminassian/platform';
import { Effect, Layer, Option } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { Api } from './api.ts';
import { Notes } from './notes.ts';

const SystemHandlers = HttpApiBuilder.group(
  Api,
  'system',
  Effect.fn(function* (handlers) {
    const app = yield* AppInfo;
    const auth = yield* Auth;
    return handlers
      .handle('health', () => Effect.succeed({ ok: true as const, app: app.name, stage: app.stage }))
      .handle('me', () => Effect.map(auth.currentUser, Option.getOrNull));
  }),
);

const NotesHandlers = HttpApiBuilder.group(
  Api,
  'notes',
  Effect.fn(function* (handlers) {
    const notes = yield* Notes;
    return handlers.handleAll({
      list: () => Effect.flatMap(CurrentUser, (user) => notes.list(user.id)),
      save: ({ params, payload }) =>
        Effect.flatMap(CurrentUser, (user) => notes.save(user.id, params.id, payload)),
      remove: ({ params }) => Effect.flatMap(CurrentUser, (user) => notes.remove(user.id, params.id)),
    });
  }),
);

const PhotosHandlers = HttpApiBuilder.group(
  Api,
  'photos',
  Effect.fn(function* (handlers) {
    const notes = yield* Notes;
    return handlers.handleAll({
      uploadUrl: ({ params, payload }) =>
        Effect.flatMap(CurrentUser, (user) =>
          Effect.map(notes.photoUploadUrl(user.id, params.id, params.photo, payload.size), (url) => ({
            url,
          })),
        ),
      add: ({ params, payload }) =>
        Effect.flatMap(CurrentUser, (user) => notes.addPhoto(user.id, params.id, params.photo, payload)),
      downloadUrl: ({ params }) =>
        Effect.flatMap(CurrentUser, (user) =>
          Effect.map(notes.photoDownloadUrl(user.id, params.id, params.photo), (url) => ({ url })),
        ),
      remove: ({ params }) =>
        Effect.flatMap(CurrentUser, (user) => notes.removePhoto(user.id, params.id, params.photo)),
    });
  }),
);

/**
 * The API's routes with their handlers, still needing the platform's services:
 * `src/server.ts` provides the real ones, tests the in-memory ones.
 * The OpenAPI document is served at `/api/openapi.json`.
 */
export const HttpLive = HttpApiBuilder.layer(Api, { openapiPath: '/api/openapi.json' }).pipe(
  Layer.provide([SystemHandlers, NotesHandlers, PhotosHandlers]),
  Layer.provide(Notes.layer),
);
