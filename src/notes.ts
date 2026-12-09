import { Db, Metrics, Storage } from '@ericminassian/platform';
import { Context, DateTime, Effect, Layer, Option } from 'effect';
import {
  MAX_PHOTOS,
  Note,
  type NoteId,
  type NoteInput,
  NoteNotFound,
  type PhotoId,
  type PhotoInput,
  PhotoNotFound,
  TooManyPhotos,
  UploadMissing,
} from './domain.ts';

/**
 * Notes and their photos, independent of HTTP. The server never sees what's
 * in them: titles, bodies and photo names arrive sealed, and photos are
 * uploaded sealed, straight from the browser to the bucket.
 */
export class Notes extends Context.Service<
  Notes,
  {
    list(owner: string): Effect.Effect<ReadonlyArray<Note>>;
    save(owner: string, id: NoteId, input: NoteInput): Effect.Effect<Note>;
    remove(owner: string, id: NoteId): Effect.Effect<void>;
    photoUploadUrl(
      owner: string,
      id: NoteId,
      photo: PhotoId,
      size: number,
    ): Effect.Effect<string, NoteNotFound | TooManyPhotos>;
    addPhoto(
      owner: string,
      id: NoteId,
      photo: PhotoId,
      input: PhotoInput,
    ): Effect.Effect<Note, NoteNotFound | TooManyPhotos | UploadMissing>;
    photoDownloadUrl(
      owner: string,
      id: NoteId,
      photo: PhotoId,
    ): Effect.Effect<string, NoteNotFound | PhotoNotFound>;
    removePhoto(owner: string, id: NoteId, photo: PhotoId): Effect.Effect<Note, NoteNotFound>;
  }
>()('locket/Notes') {
  static readonly layer = Layer.effect(
    Notes,
    Effect.gen(function* () {
      const db = yield* Db;
      const storage = yield* Storage;
      const metrics = yield* Metrics;

      // Partitioned by owner, so each user's notes are one query.
      const notes = db.collection('notes', { schema: Note, partition: 'owner', sort: 'id' });
      const photos = storage.store('photos');
      const photoKey = (owner: string, id: NoteId, photo: PhotoId) => `${owner}/${id}/${photo}`;

      const find = (owner: string, id: NoteId) =>
        Effect.flatMap(
          notes.get({ owner, id }, { consistent: true }),
          Option.match({ onNone: () => Effect.fail(new NoteNotFound({ id })), onSome: Effect.succeed }),
        );

      const list = Effect.fn('Notes.list')(function* (owner: string) {
        return yield* notes.queryAll({ owner });
      });

      const save = Effect.fn('Notes.save')(function* (owner: string, id: NoteId, input: NoteInput) {
        const now = yield* DateTime.now;
        const existing = yield* notes.get({ owner, id }, { consistent: true });
        const note: Note = Option.match(existing, {
          onNone: () => ({ owner, id, ...input, photos: [], createdAt: now, updatedAt: now }),
          onSome: (n) => ({ ...n, ...input, updatedAt: now }),
        });
        yield* notes.put(note);
        if (Option.isNone(existing)) yield* metrics.count('notes.created');
        return note;
      });

      const remove = Effect.fn('Notes.remove')(function* (owner: string, id: NoteId) {
        const existing = yield* notes.get({ owner, id }, { consistent: true });
        if (Option.isNone(existing)) return;
        yield* Effect.forEach(existing.value.photos, (p) => photos.delete(photoKey(owner, id, p.id)), {
          concurrency: 4,
          discard: true,
        });
        yield* notes.delete({ owner, id });
      });

      const photoUploadUrl = Effect.fn('Notes.photoUploadUrl')(function* (
        owner: string,
        id: NoteId,
        photo: PhotoId,
        size: number,
      ) {
        const note = yield* find(owner, id);
        if (note.photos.length >= MAX_PHOTOS) return yield* new TooManyPhotos({ max: MAX_PHOTOS });
        // Bound to the sealed file's exact size and type: the bucket refuses anything else.
        return yield* photos.uploadUrl(photoKey(owner, id, photo), {
          contentType: 'application/octet-stream',
          contentLength: size,
          expiresIn: '15 minutes',
        });
      });

      const addPhoto = Effect.fn('Notes.addPhoto')(function* (
        owner: string,
        id: NoteId,
        photo: PhotoId,
        input: PhotoInput,
      ) {
        const note = yield* find(owner, id);
        const others = note.photos.filter((p) => p.id !== photo);
        if (others.length >= MAX_PHOTOS) return yield* new TooManyPhotos({ max: MAX_PHOTOS });
        const key = photoKey(owner, id, photo);
        const { objects } = yield* photos.list(key, { limit: 1 });
        if (!objects.some((o) => o.key === key && o.size === input.size))
          return yield* new UploadMissing({ id: photo });
        const now = yield* DateTime.now;
        const updated: Note = {
          ...note,
          photos: [...others, { id: photo, ...input, addedAt: now }],
          updatedAt: now,
        };
        yield* notes.put(updated);
        yield* metrics.count('photos.added');
        return updated;
      });

      const photoDownloadUrl = Effect.fn('Notes.photoDownloadUrl')(function* (
        owner: string,
        id: NoteId,
        photo: PhotoId,
      ) {
        const note = yield* find(owner, id);
        if (!note.photos.some((p) => p.id === photo)) return yield* new PhotoNotFound({ id: photo });
        return yield* photos.downloadUrl(photoKey(owner, id, photo), { expiresIn: '5 minutes' });
      });

      const removePhoto = Effect.fn('Notes.removePhoto')(function* (
        owner: string,
        id: NoteId,
        photo: PhotoId,
      ) {
        const note = yield* find(owner, id);
        yield* photos.delete(photoKey(owner, id, photo));
        const updated: Note = { ...note, photos: note.photos.filter((p) => p.id !== photo) };
        yield* notes.put(updated);
        return updated;
      });

      return Notes.of({ list, save, remove, photoUploadUrl, addPhoto, photoDownloadUrl, removePhoto });
    }),
  );
}
