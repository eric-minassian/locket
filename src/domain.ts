/**
 * The app's data, as Effect schemas, shared by the server and the web app
 * (through `src/api.ts`). What only the user should read is `Sealed`: the
 * browser seals it with the user's key (`Vault.seal`) and opens it
 * (`Vault.open`); the server stores and returns it without being able to.
 */
import { Sealed } from '@ericminassian/platform/api';
import { Schema } from 'effect';

/** Made in the browser (`crypto.randomUUID()`), so sealed fields can be bound to it before it's saved. */
export const NoteId = Schema.String.check(Schema.isUUID(4)).pipe(Schema.brand('NoteId'));
export type NoteId = typeof NoteId.Type;

export const PhotoId = Schema.String.check(Schema.isUUID(4)).pipe(Schema.brand('PhotoId'));
export type PhotoId = typeof PhotoId.Type;

export const Title = Schema.String.check(Schema.isMaxLength(200));
export const Body = Schema.String.check(Schema.isMaxLength(20_000));

/** What a photo was called and its type: sealed too, since a file name says a lot. */
export const PhotoMeta = Schema.Struct({
  name: Schema.String.check(Schema.isMaxLength(255)),
  type: Schema.String.check(Schema.isMaxLength(100)),
});
export type PhotoMeta = typeof PhotoMeta.Type;

/** Sealed photos are stored as they come; a phone's photo is a few MB. */
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
export const MAX_PHOTOS = 12;

export const PhotoSize = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: MAX_PHOTO_BYTES }));

export const Photo = Schema.Struct({
  id: PhotoId,
  /** The sealed file's size: the server needs it to bound the upload. */
  size: PhotoSize,
  meta: Sealed(PhotoMeta),
  addedAt: Schema.DateTimeUtcFromString,
});
export type Photo = typeof Photo.Type;

export const Note = Schema.Struct({
  owner: Schema.String,
  id: NoteId,
  title: Sealed(Title),
  body: Sealed(Body),
  photos: Schema.Array(Photo),
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});
export type Note = typeof Note.Type;

export const NoteInput = Schema.Struct({ title: Sealed(Title), body: Sealed(Body) });
export type NoteInput = typeof NoteInput.Type;

export const PhotoInput = Schema.Struct({ size: PhotoSize, meta: Sealed(PhotoMeta) });
export type PhotoInput = typeof PhotoInput.Type;

export class NoteNotFound extends Schema.TaggedError<NoteNotFound, { readonly brand: unique symbol }>()(
  'NoteNotFound',
  { id: NoteId },
  { httpApiStatus: 404 },
) {}

export class PhotoNotFound extends Schema.TaggedError<PhotoNotFound, { readonly brand: unique symbol }>()(
  'PhotoNotFound',
  { id: PhotoId },
  { httpApiStatus: 404 },
) {}

/** A note holds at most `MAX_PHOTOS`. */
export class TooManyPhotos extends Schema.TaggedError<TooManyPhotos, { readonly brand: unique symbol }>()(
  'TooManyPhotos',
  { max: Schema.Int },
  { httpApiStatus: 409 },
) {}

/** `add` before the sealed file was uploaded, or with another size than was uploaded. */
export class UploadMissing extends Schema.TaggedError<UploadMissing, { readonly brand: unique symbol }>()(
  'UploadMissing',
  { id: PhotoId },
  { httpApiStatus: 409 },
) {}
