import { assert, describe, it } from '@effect/vitest';
import type { User } from '@ericminassian/platform';
import { PlatformTest } from '@ericminassian/platform/testing';
import { Effect } from 'effect';
import app from '../plat.config.ts';
import { Api } from '../src/api.ts';
import { Body, MAX_PHOTOS, NoteId, PhotoId, PhotoMeta, Title } from '../src/domain.ts';
import { HttpLive } from '../src/http.ts';

// Unit tests run the whole app (the platform's server wrapper, routing,
// validation, sign-in and handlers) on the in-memory platform: no emulator, no
// AWS. Sealed values are made with `PlatformTest.seal`, as the browser's
// `Vault.seal` makes them, with a test key per user.

const alice: User = { id: 'alice', email: 'alice@example.com', groups: [], mfa: false };
const bob: User = { id: 'bob', groups: [], mfa: false };

const setup = PlatformTest.client(Api, HttpLive, {
  app,
  users: [alice, bob],
  bindings: { app: 'locket' },
});

const noteId = () => NoteId.make(crypto.randomUUID());
const photoId = () => PhotoId.make(crypto.randomUUID());

/** A note's fields, sealed for `user` and bound to the note, as the web app seals them. */
const sealedNote = (id: NoteId, title: string, body: string, user = alice) =>
  Effect.all({
    title: PlatformTest.seal(Title, title, { user: user.id, bind: `${id}:title` }),
    body: PlatformTest.seal(Body, body, { user: user.id, bind: `${id}:body` }),
  });

describe('api', () => {
  it.effect('reports health and the signed-in user', () =>
    Effect.gen(function* () {
      const { client } = yield* setup;
      const anonymous = yield* client();
      assert.deepStrictEqual(yield* anonymous.health(), { ok: true, app: 'locket', stage: 'test' });
      assert.isNull(yield* anonymous.me());
      assert.deepStrictEqual(yield* (yield* client(alice)).me(), alice);
    }),
  );

  it.effect('requires sign-in for notes', () =>
    Effect.gen(function* () {
      const { client } = yield* setup;
      const error = yield* Effect.flip((yield* client()).notes.list());
      assert.strictEqual(error._tag, 'Unauthorized');
    }),
  );

  it.effect('stores notes sealed, and only their owner reads them back', () =>
    Effect.gen(function* () {
      const { client } = yield* setup;
      const api = yield* client(alice);
      const id = noteId();
      const payload = yield* sealedNote(id, 'Gate code', '4471, then the side door');

      const saved = yield* api.notes.save({ params: { id }, payload });
      assert.strictEqual(saved.title.envelope, payload.title.envelope);
      const [listed] = yield* api.notes.list();
      assert.strictEqual(listed?.body.envelope, payload.body.envelope);
      assert.strictEqual(
        yield* PlatformTest.open(listed!.body, { user: alice.id, bind: `${id}:body` }),
        '4471, then the side door',
      );
      // Bound to its own field: a title can't be passed off as the body.
      const swapped = yield* Effect.flip(
        PlatformTest.open(listed!.title, { user: alice.id, bind: `${id}:body` }),
      );
      assert.strictEqual(swapped.reason, 'tampered');

      assert.deepStrictEqual(yield* (yield* client(bob)).notes.list(), []);

      const edited = yield* sealedNote(id, 'Gate code', 'changed');
      const again = yield* api.notes.save({ params: { id }, payload: edited });
      assert.strictEqual(again.createdAt.epochMilliseconds, saved.createdAt.epochMilliseconds);
      assert.strictEqual(again.body.envelope, edited.body.envelope);

      yield* api.notes.remove({ params: { id } });
      assert.deepStrictEqual(yield* api.notes.list(), []);
    }),
  );

  it.effect('refuses plaintext where a sealed value belongs', () =>
    Effect.gen(function* () {
      const { fetch, telemetry } = yield* setup;
      const res = yield* Effect.promise(() =>
        fetch(
          new Request(`http://test-app.localhost/api/notes/${noteId()}`, {
            method: 'PUT',
            headers: { authorization: `Bearer ${alice.id}`, 'content-type': 'application/json' },
            body: JSON.stringify({ title: 'Gate code', body: '4471' }),
          }),
        ),
      );
      assert.strictEqual(res.status, 400);
      assert.deepStrictEqual(
        telemetry.events.filter((e) => e.t === 'err'),
        [],
      );
    }),
  );

  it.effect('takes a sealed photo only once it is uploaded, and removes it with its note', () =>
    Effect.gen(function* () {
      const { client, memory } = yield* setup;
      const api = yield* client(alice);
      const id = noteId();
      yield* api.notes.save({ params: { id }, payload: yield* sealedNote(id, 'Receipts', '') });

      const photo = photoId();
      const sealedFile = new Uint8Array(4096).fill(7);
      const meta = yield* PlatformTest.seal(
        PhotoMeta,
        { name: 'receipt.jpg', type: 'image/jpeg' },
        { bind: photo },
      );
      const input = { size: sealedFile.length, meta };

      const early = yield* Effect.flip(api.photos.add({ params: { id, photo }, payload: input }));
      assert.strictEqual(early._tag, 'UploadMissing');

      const { url } = yield* api.photos.uploadUrl({
        params: { id, photo },
        payload: { size: sealedFile.length },
      });
      assert.strictEqual(yield* memory.upload(url, sealedFile, { contentType: 'image/jpeg' }), 403);
      assert.strictEqual(
        yield* memory.upload(url, sealedFile, { contentType: 'application/octet-stream' }),
        200,
      );

      const wrongSize = yield* Effect.flip(
        api.photos.add({ params: { id, photo }, payload: { ...input, size: input.size + 1 } }),
      );
      assert.strictEqual(wrongSize._tag, 'UploadMissing');
      const withPhoto = yield* api.photos.add({ params: { id, photo }, payload: input });
      assert.deepStrictEqual(
        withPhoto.photos.map((p) => [p.id, p.size]),
        [[photo, 4096]],
      );
      assert.ok((yield* api.photos.downloadUrl({ params: { id, photo } })).url);

      // Someone else's note and photo don't exist for them.
      const bobs = yield* client(bob);
      assert.strictEqual(
        (yield* Effect.flip(bobs.photos.downloadUrl({ params: { id, photo } })))._tag,
        'NoteNotFound',
      );

      const removed = yield* api.photos.remove({ params: { id, photo } });
      assert.deepStrictEqual(removed.photos, []);
      const gone = yield* Effect.flip(api.photos.downloadUrl({ params: { id, photo } }));
      assert.strictEqual(gone._tag, 'PhotoNotFound');
    }),
  );

  it.effect(`holds at most ${MAX_PHOTOS} photos per note`, () =>
    Effect.gen(function* () {
      const { client, memory } = yield* setup;
      const api = yield* client(alice);
      const id = noteId();
      yield* api.notes.save({ params: { id }, payload: yield* sealedNote(id, 'Album', '') });
      for (let i = 0; i < MAX_PHOTOS; i++) {
        const photo = photoId();
        const { url } = yield* api.photos.uploadUrl({ params: { id, photo }, payload: { size: 16 } });
        yield* memory.upload(url, new Uint8Array(16), { contentType: 'application/octet-stream' });
        const meta = yield* PlatformTest.seal(
          PhotoMeta,
          { name: `${i}.png`, type: 'image/png' },
          { bind: photo },
        );
        yield* api.photos.add({ params: { id, photo }, payload: { size: 16, meta } });
      }
      const full = yield* Effect.flip(
        api.photos.uploadUrl({ params: { id, photo: photoId() }, payload: { size: 16 } }),
      );
      assert.strictEqual(full._tag, 'TooManyPhotos');
      yield* api.notes.remove({ params: { id } });
    }),
  );
});
