import { Alert, AlertDescription } from '@eric-minassian/design/alert';
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@eric-minassian/design/alert-dialog';
import { Button } from '@eric-minassian/design/button';
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from '@eric-minassian/design/code-block';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@eric-minassian/design/tabs';
import { Schema } from 'effect';
import { ArrowLeft, Trash2 } from 'lucide-react';

import { Note, type Photo } from '../../src/domain.ts';
import { when } from './format.ts';
import type { Entry, SaveState } from './notebook.ts';
import { Photos } from './Photos.tsx';

const saveLabel: Record<SaveState, string> = { saved: 'Saved', saving: 'Saving…', unsaved: 'Edited' };
const encodeNote = Schema.encodeSync(Note);

export function NoteEditor(props: {
  entry: Entry;
  saveState: SaveState;
  onEdit: (change: { title?: string; body?: string }) => void;
  onAddPhotos: (files: ReadonlyArray<File>) => Promise<void>;
  onRemovePhoto: (photo: Photo) => Promise<void>;
  onDelete: () => Promise<void>;
  onBack: () => void;
}) {
  const { entry } = props;
  const unreadable = entry.title === null || entry.body === null;
  const stored = JSON.stringify(encodeNote(entry.note), null, 2);

  return (
    <Tabs defaultValue="note" className="flex h-full flex-col gap-0">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-2 sm:px-4">
        <Button
          variant="ghost"
          size="icon-sm"
          className="sm:hidden"
          aria-label="All notes"
          onClick={props.onBack}
        >
          <ArrowLeft />
        </Button>
        <TabsList>
          <TabsTrigger value="note">Note</TabsTrigger>
          <TabsTrigger value="server">Stored on the server</TabsTrigger>
        </TabsList>
        <span className="ml-auto text-xs text-muted-foreground max-sm:hidden" aria-live="polite">
          {saveLabel[props.saveState]} · {when(entry.note.updatedAt)}
        </span>
        <DeleteNote onDelete={props.onDelete} />
      </div>

      <TabsContent value="note" className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6 sm:px-6">
          {unreadable ? (
            <Alert variant="warning">
              <AlertDescription>
                This note was sealed with a key from before your encryption was reset, so it can’t be opened.
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <input
                value={entry.title ?? ''}
                onChange={(e) => props.onEdit({ title: e.target.value })}
                placeholder="Title"
                aria-label="Title"
                maxLength={200}
                className="w-full bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-placeholder"
              />
              <Body value={entry.body ?? ''} onChange={(body) => props.onEdit({ body })} />
              <Photos entry={entry} onAdd={props.onAddPhotos} onRemove={props.onRemovePhoto} />
            </>
          )}
        </div>
      </TabsContent>

      <TabsContent value="server" className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-6 sm:px-6">
          <p className="text-sm text-secondary-label">
            Everything the server and its database hold for this note. The title, the text and each photo’s
            name are sealed with your key; the photos themselves are stored sealed, at the sizes below. Ids,
            sizes and times stay readable, so the server can store and order them.
          </p>
          <CodeBlock size="sm">
            <CodeBlockHeader>
              <CodeBlockTitle>notes · {entry.note.id}</CodeBlockTitle>
              <CodeBlockActions>
                <CodeBlockCopyButton value={stored} />
              </CodeBlockActions>
            </CodeBlockHeader>
            <CodeBlockContent wrap className="text-xs break-all">
              {stored}
            </CodeBlockContent>
          </CodeBlock>
        </div>
      </TabsContent>
    </Tabs>
  );
}

/** Sizes a textarea to what it holds, so the page scrolls instead of the box. */
function fit(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = '0';
  el.style.height = `${el.scrollHeight}px`;
}

/** The note's text: grows with what's written. */
function Body({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <textarea
      ref={fit}
      value={value}
      onChange={(e) => {
        fit(e.target);
        onChange(e.target.value);
      }}
      placeholder="Write something only you can read"
      aria-label="Note"
      maxLength={20_000}
      className="min-h-48 w-full resize-none bg-transparent text-base leading-relaxed outline-none placeholder:text-placeholder"
    />
  );
}

function DeleteNote({ onDelete }: { onDelete: () => Promise<void> }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Delete note" />}>
        <Trash2 />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this note?</AlertDialogTitle>
          <AlertDialogDescription>
            The note and its photos are deleted from the server.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" />}>Cancel</AlertDialogClose>
          <AlertDialogClose render={<Button variant="destructive" onClick={() => void onDelete()} />}>
            Delete
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
