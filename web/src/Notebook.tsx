import { Button } from '@eric-minassian/design/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@eric-minassian/design/empty';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@eric-minassian/design/input-group';
import { Skeleton } from '@eric-minassian/design/skeleton';
import { cn } from '@eric-minassian/design/utils';
import type { User } from '@ericminassian/platform/api';
import { NotebookPen, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { NoteId } from '../../src/domain.ts';
import { when } from './format.ts';
import { type Entry, useNotebook } from './notebook.ts';
import { NoteEditor } from './NoteEditor.tsx';
import { Shell } from './Shell.tsx';

export function Notebook({ user }: { user: User }) {
  const book = useNotebook();
  const [selected, setSelected] = useState<NoteId>();
  const [query, setQuery] = useState('');

  // Search runs here, over what this page opened: the server can't search what it can't read.
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !book.entries) return book.entries;
    return book.entries.filter((e) => `${e.title ?? ''}\n${e.body ?? ''}`.toLowerCase().includes(q));
  }, [book.entries, query]);
  const current = book.entries?.find((e) => e.note.id === selected);

  async function create() {
    const id = await book.create();
    if (id) setSelected(id);
  }

  return (
    <Shell user={user} unlocked>
      <aside className={cn('flex w-full flex-col border-r sm:w-72 sm:shrink-0', current && 'max-sm:hidden')}>
        <div className="flex items-center gap-2 p-2">
          <InputGroup className="flex-1">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              aria-label="Search notes"
            />
          </InputGroup>
          <Button size="icon" variant="outline" aria-label="New note" onClick={() => void create()}>
            <Plus />
          </Button>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 pb-2" aria-label="Notes">
          {shown === undefined ? (
            <div className="flex flex-col gap-2 p-1">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-14 rounded-lg" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">
              {query ? 'No notes match.' : 'No notes yet.'}
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {shown.map((entry) => (
                <li key={entry.note.id}>
                  <NoteRow entry={entry} active={entry.note.id === selected} onSelect={setSelected} />
                </li>
              ))}
            </ul>
          )}
        </nav>
      </aside>
      <main className={cn('min-w-0 flex-1', !current && 'max-sm:hidden')}>
        {current ? (
          <NoteEditor
            key={current.note.id}
            entry={current}
            saveState={book.saveState[current.note.id] ?? 'saved'}
            onEdit={(change) => book.edit(current, change)}
            onAddPhotos={(files) => book.addPhotos(current, files)}
            onRemovePhoto={(photo) => book.removePhoto(current, photo)}
            onDelete={async () => {
              await book.remove(current.note.id);
              setSelected(undefined);
            }}
            onBack={() => setSelected(undefined)}
          />
        ) : (
          <Empty className="h-full">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <NotebookPen />
              </EmptyMedia>
              <EmptyTitle>No note open</EmptyTitle>
              <EmptyDescription>Pick a note, or start a new one.</EmptyDescription>
            </EmptyHeader>
            <Button variant="outline" onClick={() => void create()}>
              <Plus />
              New note
            </Button>
          </Empty>
        )}
      </main>
    </Shell>
  );
}

function NoteRow({
  entry,
  active,
  onSelect,
}: {
  entry: Entry;
  active: boolean;
  onSelect: (id: NoteId) => void;
}) {
  const unreadable = entry.title === null || entry.body === null;
  const firstLine = entry.body?.split('\n').find((l) => l.trim()) ?? '';
  return (
    <button
      type="button"
      onClick={() => onSelect(entry.note.id)}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-accent',
        active && 'bg-accent',
      )}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className={cn('truncate text-sm font-medium', !entry.title && 'text-muted-foreground')}>
          {unreadable ? 'Can’t be opened' : entry.title || 'Untitled'}
        </span>
        <span className="shrink-0 text-2xs text-muted-foreground">{when(entry.note.updatedAt)}</span>
      </span>
      <span className="truncate text-xs text-muted-foreground">
        {unreadable ? 'Sealed with an older key' : firstLine || 'No text'}
      </span>
    </button>
  );
}
