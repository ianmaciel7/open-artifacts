/**
 * The empty page: "Nothing here yet", or, while the agent builds the first
 * page for someone who can edit, its working line cycling through how long
 * it takes and what the page will offer. With an agent to ask, an editor
 * picks the format the first page takes, imports files via the link below
 * (listed by name once picked), and presses Build to send the agent both;
 * the page then says what became of the request.
 */

import { uiText } from '../i18n/locale.ts';
import { useEffect, useId, useMemo, useRef, useState, type ReactElement } from 'react';
import { Check, CircleAlert, Hourglass, LoaderCircle, Sparkles, X } from 'lucide-react';
import { DASHBOARD_FORMS, IMPORT_FILE_ACCEPT } from '@openhandoff/data-core';
import { syncedNote } from '@openhandoff/editor-kit';
import { EmptyScreen, EmptyScreenLink, type EmptyScreenCard } from '@openhandoff/editor-kit/react';
import { Button, IconButton } from '@openhandoff/ui';
import { FormPicture } from '../drafts/FormPictures.tsx';
import { AGENT_WORKING_TEXT } from '../page/check.ts';
import { pickForm, storingFiles, useEmptyPage, type BuildSent, type PickedImport } from '../state/empty-page.ts';
import { addFiles, buildDashboard, removeFile } from './import-files.ts';
import {
  BUILDING_LABEL,
  BUILD_LABEL,
  CHOOSE_FORMAT_TEXT,
  EMPTY_DASHBOARD_TEXT,
  FILE_NOT_STORED_LABEL,
  IMPORT_FILE_LABEL,
  IMPORT_LINK_LABEL,
  STAGED_NOTE,
  STAGED_TEXT,
  STORING_FILE_LABEL,
  WAITING_FOR_AGENT_NOTE,
  WAITING_FOR_AGENT_TEXT,
  buildHint,
  nextTurnNote,
  removeFileLabel,
  sentToAgentText,
} from './words.ts';
import { workingLineAt } from './working-line.ts';

function useCoarsePointer(): boolean {
  return useMemo(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, []);
}

function WorkingLine(): ReactElement {
  const coarse = useCoarsePointer();
  const [start] = useState(() => Date.now());
  const [line, setLine] = useState(() => workingLineAt(0, coarse));
  useEffect(() => {
    const timer = setTimeout(() => setLine(workingLineAt(Date.now() - start, coarse)), line.forMs);
    return () => clearTimeout(timer);
  }, [line, start, coarse]);
  return (
    <p role="status" aria-live="polite" className="dash-working-line flex items-center gap-2 text-[14px] text-chrome-muted">
      <LoaderCircle className="size-4 animate-spin" aria-hidden />
      <span key={line.text ?? ''} className="dash-working-text">
        {line.text ?? AGENT_WORKING_TEXT}
      </span>
    </p>
  );
}

function ImportLink(): ReactElement {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <>
      <EmptyScreenLink onClick={() => picker.current?.click()}>
        {IMPORT_LINK_LABEL}
      </EmptyScreenLink>
      <input
        ref={picker}
        type="file"
        hidden
        multiple
        accept={IMPORT_FILE_ACCEPT}
        onChange={(event) => {
          const files = [...(event.currentTarget.files ?? [])];
          event.currentTarget.value = '';
          void addFiles(files);
        }}
      />
    </>
  );
}

const KIND_LABELS: Readonly<Record<PickedImport['kind'], string>> = { csv: 'CSV', tsv: 'TSV', json: 'JSON', text: uiText('Text'), workbook: 'Excel' };

/** The picked files, each under its name: being imported, imported (its kind), or not imported; each can be removed. */
function PickedFiles(): ReactElement | null {
  const files = useEmptyPage((state) => state.files);
  if (files.length === 0) return null;
  return (
    <ul className="dash-picked flex w-full max-w-sm flex-col gap-1 text-left" aria-label={IMPORT_FILE_LABEL}>
      {files.map((file) => (
        <li key={file.key} className="dash-picked-file flex items-center gap-2 rounded-lg bg-chrome-hover py-1 pl-3 pr-1 text-[13px]" data-state={file.state}>
          {file.state === 'storing' ? (
            <LoaderCircle className="size-3.5 shrink-0 animate-spin text-chrome-muted" aria-hidden />
          ) : file.state === 'failed' ? (
            <CircleAlert className="size-3.5 shrink-0 text-danger" aria-hidden />
          ) : (
            <Check className="size-3.5 shrink-0 text-chrome-accent" aria-hidden />
          )}
          <span className="dash-picked-name min-w-0 flex-1 truncate text-chrome-fg" title={file.name}>
            {file.name}
          </span>
          <span className="shrink-0 text-chrome-muted">
            {file.state === 'storing' ? STORING_FILE_LABEL : file.state === 'failed' ? FILE_NOT_STORED_LABEL : KIND_LABELS[file.kind]}
          </span>
          <IconButton size="sm" label={removeFileLabel(file.name)} noTooltip icon={<X className="size-3.5" />} onClick={() => removeFile(file.key)} />
        </li>
      ))}
    </ul>
  );
}

/** Build: sends the agent the format and the imported files, in the click itself (else the host only stages it). */
function BuildButton(): ReactElement {
  const sending = useEmptyPage((state) => state.sending);
  const storing = useEmptyPage(storingFiles);
  const stored = useEmptyPage((state) => state.files.filter((file) => file.state === 'stored').length);
  return (
    <div className="flex flex-col items-center gap-2">
      <Button
        variant="primary"
        size="lg"
        className="dash-build min-w-32 justify-center"
        disabled={sending || storing}
        aria-busy={sending || undefined}
        icon={sending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
        onClick={() => void buildDashboard()}
      >
        {sending ? BUILDING_LABEL : BUILD_LABEL}
      </Button>
      <p className="text-center text-[13px] text-chrome-muted">{buildHint(stored)}</p>
    </div>
  );
}

/** What became of Build's request: sent to the agent, waiting for one, or in the agent's chat. */
function BuildSentNote({ sent }: { sent: BuildSent }): ReactElement {
  const title = sent.status === 'delivered' ? sentToAgentText(sent.agent) : sent.status === 'staged' ? STAGED_TEXT : WAITING_FOR_AGENT_TEXT;
  const note =
    sent.status === 'delivered' ? null : sent.status === 'staged' ? STAGED_NOTE : sent.syncedAt ? syncedNote(sent.syncedAt) : sent.wakesIdle ? WAITING_FOR_AGENT_NOTE : nextTurnNote(sent.agent);
  return (
    <div role="status" className="dash-build-sent flex w-full max-w-md flex-col items-center gap-2 text-center" data-status={sent.status}>
      <p className="flex items-center gap-2 text-[14px] font-medium text-chrome-fg">
        {sent.status === 'delivered' ? <Check className="size-4 text-chrome-accent" aria-hidden /> : <Hourglass className="size-4 text-chrome-muted" aria-hidden />}
        {title}
      </p>
      <p className="dash-build-summary text-[13px] text-chrome-fg">{sent.summary}</p>
      {note === null ? null : <p className="text-[13px] text-chrome-muted">{note}</p>}
    </div>
  );
}

/** The choices for the first build: the format cards, the import link, and once files are picked, the file list and Build. */
function StartChoices(): ReactElement {
  const form = useEmptyPage((state) => state.form);
  const files = useEmptyPage((state) => state.files);
  const sent = useEmptyPage((state) => state.sent);
  const name = useId();
  if (sent !== null) return <BuildSentNote sent={sent} />;

  const cards: EmptyScreenCard[] = DASHBOARD_FORMS.map(({ key, name: label }) => ({
    key,
    value: key,
    label: uiText(label),
    selected: key === form,
    onSelect: () => pickForm(key),
    className: 'dash-form',
    tileClassName: 'dash-form-picture bg-chrome-hover p-0',
    attrs: { 'data-form': key },
    preview: <FormPicture form={key} className="size-full" />,
  }));

  return (
    <EmptyScreen
      title={EMPTY_DASHBOARD_TEXT}
      description={CHOOSE_FORMAT_TEXT}
      cards={cards}
      radioName={name}
      cardsClassName="dash-forms"
      action={<ImportLink />}
    >
      {files.length > 0 ? (
        <>
          <PickedFiles />
          <BuildButton />
        </>
      ) : null}
    </EmptyScreen>
  );
}

/**
 * The page with no files: the agent's working line while it builds one for an editor; with `offer`, the shared
 * empty screen with format choices and import link; else "Nothing here yet".
 */
export function EmptyDashboard({ editable, working, offer }: { editable: boolean; working: boolean; offer: boolean }): ReactElement {
  const busy = editable && working;
  return (
    <div className="dash-empty" data-waits={editable ? '' : undefined} data-forms={offer && !busy ? '' : undefined} data-uncommentable="">
      {busy ? (
        <WorkingLine />
      ) : offer ? (
        <StartChoices />
      ) : (
        <EmptyScreen title={EMPTY_DASHBOARD_TEXT} />
      )}
    </div>
  );
}
