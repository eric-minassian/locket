import { Button } from '@eric-minassian/design/button';
import { Skeleton } from '@eric-minassian/design/skeleton';
import { Spinner } from '@eric-minassian/design/spinner';
import { ImageOff, ImagePlus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MAX_PHOTOS, type NoteId, type Photo } from '../../src/domain.ts';
import { type Entry, type OpenedPhoto, openPhoto } from './notebook.ts';

export function Photos({
  entry,
  onAdd,
  onRemove,
}: {
  entry: Entry;
  onAdd: (files: ReadonlyArray<File>) => Promise<void>;
  onRemove: (photo: Photo) => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState(false);
  const photos = entry.note.photos;

  return (
    <section className="flex flex-col gap-2" aria-label="Photos">
      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((photo) => (
            <li key={photo.id}>
              <Thumbnail noteId={entry.note.id} photo={photo} onRemove={() => onRemove(photo)} />
            </li>
          ))}
        </ul>
      )}
      <div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            if (!files.length) return;
            setAdding(true);
            void onAdd(files).finally(() => setAdding(false));
          }}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={adding || photos.length >= MAX_PHOTOS}
          onClick={() => input.current?.click()}
        >
          {adding ? <Spinner /> : <ImagePlus />}
          {adding ? 'Sealing and uploading…' : 'Add photos'}
        </Button>
      </div>
    </section>
  );
}

function Thumbnail({
  noteId,
  photo,
  onRemove,
}: {
  noteId: NoteId;
  photo: Photo;
  onRemove: () => Promise<void>;
}) {
  const [opened, setOpened] = useState<OpenedPhoto | null>();
  useEffect(() => {
    let live = true;
    void openPhoto(noteId, photo).then((p) => live && setOpened(p));
    return () => {
      live = false;
    };
  }, [noteId, photo]);

  return (
    <div className="group relative aspect-square overflow-hidden rounded-lg border bg-muted">
      {opened === undefined ? (
        <Skeleton className="size-full rounded-none" />
      ) : opened === null ? (
        <div
          className="flex size-full items-center justify-center text-muted-foreground"
          title="Can’t be opened"
        >
          <ImageOff className="size-5" />
        </div>
      ) : (
        <a href={opened.url} target="_blank" rel="noreferrer" title={opened.meta.name}>
          <img src={opened.url} alt={opened.meta.name} className="size-full object-cover" />
        </a>
      )}
      <Button
        variant="glass"
        size="icon-xs"
        aria-label="Remove photo"
        className="absolute top-1 right-1 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
        onClick={() => void onRemove()}
      >
        <X />
      </Button>
    </div>
  );
}
