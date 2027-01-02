import { uiFormat, uiText } from '../i18n/locale.ts';
import { Code2, FolderUp, Layers, PenLine, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { EmptyScreen, type EmptyScreenCard } from '@openhandoff/editor-kit/react';
import { Button, IconButton, cn, toast } from '@openhandoff/ui';
import { isDirty, useFiles } from '../sync/files.ts';
import { useView } from '../app/view.ts';
import { REQUESTS, sendPrepared, useAgent } from '../agent/agent.ts';
import { importBrandFiles, removeImportedFile, type ImportedFile } from '../model/edit.ts';
import { flush, retrySync } from '../sync/sync.ts';
import { useTransfer } from '../sync/transfer.ts';
import { session } from '../host/session.ts';
import { droppedBrandFiles, isBrandFile } from '../files/drop-files.ts';

export function Welcome({ setIntake, intakeDrop }: { setIntake(active: boolean): void; intakeDrop: RefObject<((files: File[]) => Promise<void>) | null> }) {
  const agent = useAgent((s) => s.status);
  const readOnly = useFiles((s) => s.readOnly);
  const save = useFiles((s) => s.save);
  const stopped = useTransfer((s) => s.paused || s.disconnected);
  const [panel, setPanel] = useState(false);
  const [pending, setPending] = useState<File[]>([]);
  const [kept, setKept] = useState<ImportedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);
  const saveNote = !kept.length || save === 'saved' || readOnly ? ''
    : stopped ? uiText('The last save failed; creating tries it again.')
    : uiText('The page is still saving.');
  // Where the files went, for going there once the system is asked for: Assets if any landed there, else Typography.
  const landTo = useRef<'assets' | 'typography' | null>(null);
  const choose = async (selection: File[]) => {
    const files = selection.filter(isBrandFile);
    if (!files.length || busy || readOnly) return;
    setPanel(true);
    setIntake(true);
    setBusy(true);
    setNotice('');
    try {
      const saved = await importBrandFiles(files);
      if (saved.length) landTo.current = landTo.current === 'assets' || saved.some((item) => !('fontPath' in item)) ? 'assets' : 'typography';
      const accepted = new Set(saved.map((item) => item.file));
      const refused = files.filter((file) => !accepted.has(file));
      setKept((previous) => [...previous, ...saved]);
      setPending((previous) => [...previous.filter((file) => !files.includes(file)), ...refused]);
      if (refused.length) setNotice(uiText('Some files could not be added. Retry or remove them.'));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    intakeDrop.current = choose;
    return () => { intakeDrop.current = null; };
  });
  const remove = async (item: ImportedFile) => {
    setBusy(true);
    try {
      if (await removeImportedFile(item)) setKept((list) => list.filter((entry) => entry !== item));
    } finally {
      setBusy(false);
    }
  };
  const create = async () => {
    setBusy(true);
    try {
      if (stopped || save === 'offline') await retrySync();
      else await flush();
      const current = useFiles.getState();
      if (current.readOnly) return;
      if (isDirty(current) || current.save !== 'saved') {
        toast.add({ title: uiText('The files are still saving. Try Create design system again after they sync.') });
        return;
      }
      const result = await sendPrepared(REQUESTS.fromUploads, '', 'Create design system');
      if (result && result.status !== 'failed') {
        setIntake(false);
        if (landTo.current) useView.getState().go(landTo.current);
        landTo.current = null;
      }
    } finally {
      setBusy(false);
    }
  };
  const request = async (text: string, title: string) => {
    setBusy(true);
    try {
      await sendPrepared(text, '', title);
    } finally {
      setBusy(false);
    }
  };

  const canAsk = !readOnly && !busy && session().isOwner;
  const cards: EmptyScreenCard[] = [
    {
      key: 'github',
      label: uiText('GitHub'),
      disabled: !canAsk,
      onSelect: () => void request(REQUESTS.fromCode, 'Sync from GitHub'),
      attrs: { 'data-ds-start': 'github' },
      preview: (
        <span className="flex size-11 items-center justify-center rounded-xl bg-chrome-hover text-chrome-accent">
          <Code2 className="size-6" strokeWidth={1.6} />
        </span>
      ),
    },
    {
      key: 'connectors',
      label: uiText('Connectors'),
      disabled: !canAsk,
      onSelect: () => void request(REQUESTS.fromConnectors, 'Build from connectors'),
      attrs: { 'data-ds-start': 'connectors' },
      preview: (
        <span className="flex size-11 items-center justify-center rounded-xl bg-chrome-hover text-chrome-accent">
          <Layers className="size-6" strokeWidth={1.6} />
        </span>
      ),
    },
    {
      key: 'files',
      label: uiText('Files'),
      disabled: readOnly || busy,
      onSelect: () => setPanel(true),
      attrs: { 'data-ds-start': 'files' },
      preview: (
        <span className="flex size-11 items-center justify-center rounded-xl bg-chrome-hover text-chrome-accent">
          <Upload className="size-6" strokeWidth={1.6} />
        </span>
      ),
    },
    {
      key: 'manual',
      label: uiText('Manual'),
      disabled: readOnly,
      onSelect: () => useView.getState().go('colors'),
      attrs: { 'data-ds-start': 'manual', 'data-testid': 'ds-start-by-hand' },
      preview: (
        <span className="flex size-11 items-center justify-center rounded-xl bg-chrome-hover text-chrome-accent">
          <PenLine className="size-6" strokeWidth={1.6} />
        </span>
      ),
    },
  ];

  return (
    <div
      data-system-welcome=""
      className={cn('mx-auto max-w-3xl py-6', dropping && 'outline-2 outline-dashed outline-accent')}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          setDropping(!readOnly && !busy);
        }
      }}
      onDragLeave={(event) => {
        // Moving onto a heading, a field or a button is not leaving the page.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setDropping(false);
        if (!busy && !readOnly) void droppedBrandFiles(event.dataTransfer).then(choose).catch(() => toast.add({ title: uiText('Could not read these files') }));
      }}
    >
      {panel ? (
        <div className="mx-auto flex max-w-2xl flex-col gap-4">
          <h1 className="text-[24px] font-semibold tracking-tight">{uiText('Upload your brand\u2019s files')}</h1>
          <p className="text-sm text-fg-muted">{uiText('Drop logos, fonts, brand guidelines and token files here.')}</p>
          <input type="file" multiple hidden ref={filesInput} onChange={(event) => { void choose([...event.target.files ?? []]); event.target.value = ''; }} />
          <input type="file" multiple hidden ref={folderInput} {...{ webkitdirectory: '' }} onChange={(event) => { void choose([...event.target.files ?? []]); event.target.value = ''; }} />
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy || readOnly} icon={<Upload />} onClick={() => filesInput.current?.click()}>{uiText('Choose files')}</Button>
            <Button disabled={busy || readOnly} icon={<FolderUp />} onClick={() => folderInput.current?.click()}>{uiText('Choose a folder')}</Button>
          </div>
          <ul className="space-y-1 text-sm">
            {kept.map((item, i) => (
              <li key={i} className="flex items-center gap-2">
                {item.file.webkitRelativePath || item.file.name} {uiText('\xb7 Added')}
                <IconButton label={uiFormat`Remove ${item.file.name}`} disabled={busy || readOnly} icon={<X />} onClick={() => void remove(item)} />
              </li>
            ))}
            {pending.map((file, i) => (
              <li key={i} className="flex items-center gap-2">
                {file.webkitRelativePath || file.name}
                <IconButton label={uiFormat`Remove ${file.name}`} disabled={busy} icon={<X />} onClick={() => setPending((list) => list.filter((_, n) => i !== n))} />
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button disabled={busy} onClick={() => { setPanel(false); setIntake(false); setPending([]); setKept([]); setNotice(''); landTo.current = null; }}>{uiText('Back')}</Button>
            {pending.length > 0 && <Button disabled={busy || readOnly} onClick={() => void choose(pending)}>{uiText('Retry files')}</Button>}
            <Button variant="primary" disabled={readOnly || busy || !session().isOwner || !kept.length} onClick={() => void create()}>{uiText('Create design system')}</Button>
          </div>
          <span role="status" className="text-sm text-fg-muted">
            {busy ? uiText('Adding brand files\u2026') : [notice, saveNote].filter(Boolean).join(' ')}
          </span>
        </div>
      ) : (
        <EmptyScreen
          title={uiText('Nothing here yet')}
          description={uiText('Choose where to start or ask the agent.')}
          cards={cards}
          className="px-2 py-8 print:hidden"
        >
          {agent.busy ? (
            <p data-system-building="" className="rounded-md bg-accent-soft px-3 py-2 text-sm" role="status">
              {agent.waitingForPerson ? uiFormat`${agent.name} is waiting for your answer.` : uiFormat`${agent.name} is preparing this design system.`}
            </p>
          ) : null}
        </EmptyScreen>
      )}
    </div>
  );
}
