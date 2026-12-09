/**
 * The HTTP API, defined once as schemas. The server implements it
 * (`src/http.ts`) and the web app calls it through a client generated from it
 * (`web/src/client.ts`), so both sides always agree on paths, payloads and
 * errors. The web app imports this file: keep it free of server-only imports.
 */
import { Authentication, User } from '@ericminassian/platform/api';
import { Schema } from 'effect';
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from 'effect/http-api';
import {
  Note,
  NoteId,
  NoteInput,
  NoteNotFound,
  PhotoId,
  PhotoInput,
  PhotoNotFound,
  PhotoSize,
  TooManyPhotos,
  UploadMissing,
} from './domain.ts';

export class SystemApi extends HttpApiGroup.make('system', { topLevel: true }).add(
  HttpApiEndpoint.get('health', '/health', {
    success: Schema.Struct({ ok: Schema.Literal(true), app: Schema.String, stage: Schema.String }),
  }),
  /** The signed-in user, or null. */
  HttpApiEndpoint.get('me', '/me', { success: Schema.NullOr(User) }),
) {}

/** A user's own notes. Every endpoint requires sign-in (`Authentication` provides `CurrentUser`). */
export class NotesApi extends HttpApiGroup.make('notes')
  .add(
    HttpApiEndpoint.get('list', '/', { success: Schema.Array(Note) }),
    /** Creates the note or replaces its title and body. */
    HttpApiEndpoint.put('save', '/:id', { params: { id: NoteId }, payload: NoteInput, success: Note }),
    HttpApiEndpoint.delete('remove', '/:id', { params: { id: NoteId }, success: HttpApiSchema.NoContent }),
  )
  .middleware(Authentication)
  .prefix('/notes') {}

/**
 * A note's photos, sealed in the browser: ask for an upload URL for the
 * sealed file's size, `PUT` it there, then `add` it to the note.
 */
export class PhotosApi extends HttpApiGroup.make('photos')
  .add(
    HttpApiEndpoint.post('uploadUrl', '/:id/photos/:photo/upload', {
      params: { id: NoteId, photo: PhotoId },
      payload: Schema.Struct({ size: PhotoSize }),
      success: Schema.Struct({ url: Schema.String }),
      error: [NoteNotFound, TooManyPhotos],
    }),
    HttpApiEndpoint.put('add', '/:id/photos/:photo', {
      params: { id: NoteId, photo: PhotoId },
      payload: PhotoInput,
      success: Note,
      error: [NoteNotFound, TooManyPhotos, UploadMissing],
    }),
    HttpApiEndpoint.get('downloadUrl', '/:id/photos/:photo', {
      params: { id: NoteId, photo: PhotoId },
      success: Schema.Struct({ url: Schema.String }),
      error: [NoteNotFound, PhotoNotFound],
    }),
    HttpApiEndpoint.delete('remove', '/:id/photos/:photo', {
      params: { id: NoteId, photo: PhotoId },
      success: Note,
      error: NoteNotFound,
    }),
  )
  .middleware(Authentication)
  .prefix('/notes') {}

export class Api extends HttpApi.make('locket')
  .add(SystemApi)
  .add(NotesApi)
  .add(PhotosApi)
  .prefix('/api')
  .annotateMerge(OpenApi.annotations({ title: 'locket' })) {}
