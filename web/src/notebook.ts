/**
 * The notebook in the browser: notes as the server holds them (sealed), and
 * what they say, opened here with the user's key. Edits are sealed before
 * they leave the page; photos are sealed before upload and opened after
 * download.
 */
import { toast } from '@eric-minassian/design/toast';
import { Vault } from '@ericminassian/platform/client';
import { Cause, Data, Effect, Exit, Option } from 'effect';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Body,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  type Note,
  NoteId,
  type Photo,
  PhotoId,
  PhotoMeta,
  Title,
} from '../../src/domain.ts';
import { api } from './client.ts';

/** A note's text, opened; `null` when it won't open (sealed with a key from before a reset). */
export interface Entry {
  readonly note: Note;
  readonly title: string | null;
  readonly body: string | null;
}

/** Bound to the note and the field, so the server can't move a value to another note or field. */
const titleBind = (id: NoteId) => `${id}:title`;
const bodyBind = (id: NoteId) => `${id}:body`;

const opened = <A>(effect: Effect.Effect<A, unknown>) =>
  effect.pipe(
    Effect.map((a): A | null => a),
    Effect.orElseSucceed(() => null),
  );

const openNote = (note: Note): Effect.Effect<Entry> =>
  Effect.all({
    title: opened(Vault.open(note.title, { bind: titleBind(note.id) })),
    body: opened(Vault.open(note.body, { bind: bodyBind(note.id) })),
  }).pipe(Effect.map(({ title, body }) => ({ note, title, body })));

const sealNote = (id: NoteId, title: string, body: string) =>
  Effect.all({
    title: Vault.seal(Title, title, { bind: titleBind(id) }),
    body: Vault.seal(Body, body, { bind: bodyBind(id) }),
  });

/** Runs `effect`; a failure becomes a toast saying what didn't happen. */
async function run<A, E>(effect: Effect.Effect<A, E>, failed: string): Promise<A | undefined> {
  const exit = await Effect.runPromiseExit(effect);
  if (Exit.isSuccess(exit)) return exit.value;
  console.error(failed, Cause.pretty(exit.cause));
  toast.add({ type: 'error', title: failed });
  return undefined;
}

const SAVE_DELAY_MS = 600;

class PhotoNotAdded extends Data.TaggedError('PhotoNotAdded')<{ readonly reason: string }> {}

const newestFirst = (a: Entry, b: Entry) =>
  b.note.updatedAt.epochMilliseconds - a.note.updatedAt.epochMilliseconds;

export type SaveState = 'saved' | 'saving' | 'unsaved';

export function useNotebook() {
  const [entries, setEntries] = useState<ReadonlyArray<Entry>>();
  const [saveState, setSaveState] = useState<Record<string, SaveState>>({});
  const pending = useRef(new Map<NoteId, ReturnType<typeof setTimeout>>());

  const put = useCallback((entry: Entry) => {
    setEntries((all) => {
      const others = (all ?? []).filter((e) => e.note.id !== entry.note.id);
      return [entry, ...others].toSorted(newestFirst);
    });
  }, []);

  const setNote = useCallback((note: Note) => {
    setEntries((all) => (all ?? []).map((e) => (e.note.id === note.id ? { ...e, note } : e)));
  }, []);

  useEffect(() => {
    const load = async () => {
      const loaded = await run(
        Effect.gen(function* () {
          const client = yield* api;
          const notes = yield* client.notes.list();
          return yield* Effect.forEach(notes, openNote, { concurrency: 8 });
        }),
        'Couldn’t load your notes',
      );
      setEntries((loaded ?? []).toSorted(newestFirst));
    };
    void load();
  }, []);

  const save = useCallback(
    (id: NoteId, title: string, body: string) =>
      run(
        Effect.gen(function* () {
          const client = yield* api;
          const payload = yield* sealNote(id, title, body);
          return yield* client.notes.save({ params: { id }, payload });
        }),
        'Couldn’t save that note',
      ),
    [],
  );

  const create = useCallback(async () => {
    const id = NoteId.make(crypto.randomUUID());
    const note = await save(id, '', '');
    if (!note) return undefined;
    put({ note, title: '', body: '' });
    return id;
  }, [put, save]);

  /** Changes the text here at once, and saves it once typing pauses. */
  const edit = useCallback(
    (entry: Entry, change: { title?: string; body?: string }) => {
      const title = change.title ?? entry.title ?? '';
      const body = change.body ?? entry.body ?? '';
      const id = entry.note.id;
      setEntries((all) => (all ?? []).map((e) => (e.note.id === id ? { ...e, title, body } : e)));
      setSaveState((s) => ({ ...s, [id]: 'unsaved' }));
      clearTimeout(pending.current.get(id));
      pending.current.set(
        id,
        setTimeout(() => {
          pending.current.delete(id);
          setSaveState((s) => ({ ...s, [id]: 'saving' }));
          const flush = async () => {
            const note = await save(id, title, body);
            if (note) setNote(note);
            setSaveState((s) => ({ ...s, [id]: note ? 'saved' : 'unsaved' }));
          };
          void flush();
        }, SAVE_DELAY_MS),
      );
    },
    [save, setNote],
  );

  const remove = useCallback(async (id: NoteId) => {
    clearTimeout(pending.current.get(id));
    const done = await run(
      Effect.flatMap(api, (client) => Effect.as(client.notes.remove({ params: { id } }), true)),
      'Couldn’t delete that note',
    );
    if (done) setEntries((all) => (all ?? []).filter((e) => e.note.id !== id));
  }, []);

  const addPhotos = useCallback(
    async (entry: Entry, files: ReadonlyArray<File>) => {
      const id = entry.note.id;
      const room = MAX_PHOTOS - entry.note.photos.length;
      if (files.length > room) toast.add({ type: 'warning', title: `A note holds ${MAX_PHOTOS} photos` });
      for (const file of files.slice(0, Math.max(0, room))) {
        if (file.size > MAX_PHOTO_BYTES) {
          toast.add({ type: 'warning', title: `${file.name} is over ${MAX_PHOTO_BYTES / 1024 / 1024} MB` });
          continue;
        }
        const note = await run(
          Effect.gen(function* () {
            const photo = PhotoId.make(crypto.randomUUID());
            const sealed = yield* Vault.sealFile(file);
            if (sealed.size > MAX_PHOTO_BYTES) return yield* new PhotoNotAdded({ reason: 'too large' });
            const meta = yield* Vault.seal(PhotoMeta, { name: file.name, type: file.type }, { bind: photo });
            const client = yield* api;
            const { url } = yield* client.photos.uploadUrl({
              params: { id, photo },
              payload: { size: sealed.size },
            });
            const res = yield* Effect.tryPromise(() =>
              fetch(url, {
                method: 'PUT',
                body: sealed,
                headers: { 'content-type': 'application/octet-stream' },
              }),
            );
            if (!res.ok) return yield* new PhotoNotAdded({ reason: `the upload got ${res.status}` });
            photoCache.set(
              photo,
              Promise.resolve({ url: URL.createObjectURL(file), meta: { name: file.name, type: file.type } }),
            );
            return yield* client.photos.add({ params: { id, photo }, payload: { size: sealed.size, meta } });
          }),
          `Couldn’t add ${file.name}`,
        );
        if (note) setNote(note);
      }
    },
    [setNote],
  );

  const removePhoto = useCallback(
    async (entry: Entry, photo: Photo) => {
      const note = await run(
        Effect.flatMap(api, (client) =>
          client.photos.remove({ params: { id: entry.note.id, photo: photo.id } }),
        ),
        'Couldn’t remove that photo',
      );
      if (note) {
        setNote(note);
        void photoCache.get(photo.id)?.then((p) => p && URL.revokeObjectURL(p.url));
        photoCache.delete(photo.id);
      }
    },
    [setNote],
  );

  return { entries, saveState, create, edit, remove, addPhotos, removePhoto };
}

// ---------------------------------------------------------------- photos

export interface OpenedPhoto {
  readonly url: string;
  readonly meta: PhotoMeta;
}

/** Photos opened on this page, by id: each is downloaded and opened once. */
const photoCache = new Map<PhotoId, Promise<OpenedPhoto | null>>();

/** A photo, downloaded sealed and opened here, as an object URL; `null` when it won't open. */
export function openPhoto(noteId: NoteId, photo: Photo): Promise<OpenedPhoto | null> {
  let opening = photoCache.get(photo.id);
  if (!opening) {
    opening = Effect.runPromise(
      Effect.gen(function* () {
        const meta = yield* Vault.open(photo.meta, { bind: photo.id });
        const client = yield* api;
        const { url } = yield* client.photos.downloadUrl({ params: { id: noteId, photo: photo.id } });
        const sealed = yield* Effect.tryPromise(() => fetch(url).then((r) => r.blob()));
        const file = yield* Vault.openFile(sealed, { type: meta.type });
        return Option.some({ url: URL.createObjectURL(file), meta });
      }).pipe(
        Effect.orElseSucceed(() => Option.none<OpenedPhoto>()),
        Effect.map(Option.getOrNull),
      ),
    );
    photoCache.set(photo.id, opening);
  }
  return opening;
}
