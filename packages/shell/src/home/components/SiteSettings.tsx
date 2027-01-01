/**
 * A site's own sections of the library page's Settings tab, drawn with the page's settings blocks: Types (the published
 * catalog or a one-domain site's built-in editors for admins), Default folder, Members, Account and Trash
 * (Restore, and the owner's Delete forever after a confirmation; how long the site keeps it). The models of this browser
 * are the page's shared sections (site-library.ts's `siteSettings`). Every result is a line in its section.
 */

import {
  Dialog,
  SettingsGroup,
  SettingsNote,
  SettingsRow,
  SettingsTypeIcon,
  SettingsButton,
  SettingsSegmented,
  usePage,
  type SettingsSectionEntry,
} from '@openhandoff/library-page';
import type { LinkSiteType, SiteTypesResult, SiteTypeVisibility } from '@openhandoff/protocol';
import {
  Badge,
  Button,
  ConfirmDialog,
  Dialog as KitDialog,
  IconButton,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  Menu,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  SwitchInput,
  errorToast,
  toast,
} from '@openhandoff/ui';
import { Check, ChevronDown, CircleUserRound, Ellipsis, FolderInput, Search, Shapes, Trash2, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { HomeCloud } from '../../lib/cloud.ts';
import { ago, copyText } from '../../lib/format.ts';
import { locale, t, type MessageKey } from '../../lib/i18n.ts';
import { createSiteTypesApi, typePageHref } from '../../lib/site-types.ts';
import { loadTrash, purgeTrashed, restoreTrashed } from '../actions.ts';
import { homeBoot } from '../host.ts';
import type { SiteSection } from '../site-library.ts';
import { useHome } from '../store.ts';
import { keepNote, offersPurge, trashRows, type TrashRow } from '../trash.ts';
import { AccountSettings } from './AccountSettings.tsx';
import { DefaultFolder } from './DefaultFolder.tsx';
import { Members } from './Members.tsx';
import { siteStore } from './SiteHome.tsx';

const siteTypes = createSiteTypesApi();

/** A type's visibility, in words. */
export const VISIBILITY_LABEL: Record<SiteTypeVisibility, MessageKey> = { private: 'siteTypePrivate', link: 'siteTypeLink', site: 'siteTypeSite' };

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Two sentences in a row: a space between them in English, none in Chinese. */
const sentences = (...parts: readonly (string | null | undefined)[]): string => parts.filter(Boolean).join(locale.startsWith('zh') ? '' : ' ');

/** Who published a type, in words. */
export const publisherName = (type: Pick<LinkSiteType, 'publisher'>): string => type.publisher.name ?? t('siteTypeUnnamedPublisher');

/** One added type: its name (a link to its page), who sees it, version and publisher; its switch and menu. */
function SiteTypeRow({ type, onChanged }: { type: LinkSiteType; onChanged: () => void }) {
  const manages = type.mine || !!homeBoot.cloud?.siteAdmin;
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const run = async (change: () => Promise<string | null>): Promise<void> => {
    setBusy(true);
    try {
      const said = await change();
      if (said) toast.add({ title: said });
      onChanged();
    } catch (error) {
      errorToast(t('siteTypeCouldNot', { error: errorText(error) }));
    }
    setBusy(false);
  };
  const toggle = (on: boolean): void => void run(async () => (await siteTypes.setEnabled(type.id, on), t(on ? 'siteTypeTurnedOn' : 'siteTypeTurnedOff', { name: type.name })));
  const see = (visibility: SiteTypeVisibility): void => void run(async () => (await siteTypes.setVisibility(type.id, visibility), null));
  const remove = (): void => {
    setConfirm(false);
    void run(async () => {
      const out = await siteTypes.unpublish(type.id);
      return out.removed ? t('siteTypeRemoved', { name: type.name }) : t('siteTypeDelistedNow', { name: type.name, count: out.artifacts });
    });
  };
  return (
    <Item data-site-type-row={type.id}>
      <ItemMedia>
        <SettingsTypeIcon id={type.id} builtin={false} />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>
          <a href={typePageHref(type.id)} data-site-type={type.id} className="truncate hover:underline">
            {type.name}
          </a>
          <Badge>{t(VISIBILITY_LABEL[type.visibility])}</Badge>
          {type.unpublished && <Badge>{t('siteTypeOff')}</Badge>}
        </ItemTitle>
        <ItemDescription>
          v{type.version} · {t('siteTypeBy', { name: publisherName(type), when: type.updatedAt ? ago(type.updatedAt) : '' })}
        </ItemDescription>
      </ItemContent>
      {manages && (
        <ItemActions>
          <span data-site-type-switch={type.id}>
            <SwitchInput checked={!type.unpublished} disabled={busy} aria-label={t('siteTypeEnabled', { name: type.name })} onChange={toggle} />
          </span>
          <Menu
            align="end"
            trigger={<IconButton label={t('siteTypeMore', { name: type.name })} noTooltip disabled={busy} data-site-type-more={type.id} icon={<Ellipsis className="size-4" />} />}
          >
            {!type.unpublished && (
              <>
                <MenuLabel>{t('siteTypeWhoSees')}</MenuLabel>
                {(['private', 'link', 'site'] as const).map((value) => (
                  <MenuItem key={value} icon={<Check className={type.visibility === value ? 'size-4' : 'invisible size-4'} />} onSelect={() => value !== type.visibility && see(value)}>
                    {t(VISIBILITY_LABEL[value])}
                  </MenuItem>
                ))}
                <MenuSeparator />
              </>
            )}
            <MenuItem danger icon={<Trash2 className="size-4" />} data={{ 'data-delete-type': '' }} onSelect={() => setConfirm(true)}>
              {t('siteTypeDelete')}
            </MenuItem>
          </Menu>
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title={t('siteTypeDeleteTitle', { name: type.name })}
            description={t('siteTypeDeleteBody')}
            confirmLabel={t('siteTypeDelete')}
            cancelLabel={t('cancel')}
            initialFocus="cancel"
            danger
            onConfirm={remove}
          />
        </ItemActions>
      )}
    </Item>
  );
}

/** The editors the site is built with, for its admins, side by side: names from the home page's boot (no catalog API). */
function BuiltinTypesSection({ types }: { types: NonNullable<HomeCloud['builtinTypes']> }) {
  return (
    <SettingsGroup data-home-builtin-types="" title={`${t('siteBuiltinTypes')} (${types.length})`}>
      <SettingsRow
        label={
          <span className="oa-site-builtins">
            {types.map(({ id, title }) => (
              <span key={id} data-builtin-type={id} title={id}>
                <SettingsTypeIcon id={id} builtin />
                {title}
              </span>
            ))}
          </span>
        }
      />
    </SettingsGroup>
  );
}

/** The site runs no agent: a new type is started by pasting this request into the person's own agent. */
function CreateTypeDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const prompt = t('siteTypeCreatePrompt', { site: location.origin });
  const copy = (): void =>
    void copyText(prompt).then((done) => {
      if (!done) return errorToast(t('siteTypeCopyFailed'));
      toast.add({ title: t('siteTypeCopied') });
      onClose();
    });
  return (
    <KitDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={t('siteTypeNewAgent')}
      description={t('siteTypeCreateBody')}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button variant="primary" onClick={copy}>
            {t('siteTypeCopy')}
          </Button>
        </>
      }
    >
      <pre className="max-h-48 overflow-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap select-all [overflow-wrap:anywhere]">{prompt}</pre>
    </KitDialog>
  );
}

/** "New type": make one with your own agent, or (an admin) upload its .zip, after a warning: its pages run code. */
function NewType({ canUpload, onAdded }: { canUpload: boolean; onAdded: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [creating, setCreating] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const add = async (chosen: File): Promise<void> => {
    setFile(null);
    setBusy(true);
    try {
      const type = await siteTypes.upload(chosen);
      toast.add({ title: t(type.visibility === 'private' ? 'siteTypeAdded' : 'siteTypeNewVersion', { name: type.name }) });
      onAdded();
    } catch (error) {
      errorToast(errorText(error));
    }
    setBusy(false);
  };
  return (
    <div data-add-type="">
      <Menu
        align="end"
        trigger={
          <Button variant="primary" size="lg" disabled={busy} data-new-type="">
            {t('siteTypeNew')}
            <ChevronDown className="size-4" />
          </Button>
        }
      >
        <MenuItem data={{ 'data-create-type': '' }} onSelect={() => setCreating(true)}>
          {t('siteTypeNewAgent')}
        </MenuItem>
        {canUpload && (
          <MenuItem data={{ 'data-upload-type': '' }} onSelect={() => input.current?.click()}>
            {t('siteTypeNewZip')}
          </MenuItem>
        )}
      </Menu>
      <input
        ref={input}
        type="file"
        accept=".zip,.oatype"
        hidden
        onChange={(event) => {
          setFile(event.target.files?.[0] ?? null);
          event.target.value = '';
        }}
      />
      <CreateTypeDialog open={creating} onClose={() => setCreating(false)} />
      <ConfirmDialog
        open={!!file}
        onOpenChange={(next) => !next && setFile(null)}
        title={t('siteTypeAddTitle', { name: file?.name ?? '' })}
        description={`${t('siteTypeAddWarning')} ${t('siteTypeAddHint')}`}
        confirmLabel={t('siteTypeAdd')}
        cancelLabel={t('cancel')}
        initialFocus="cancel"
        onConfirm={() => file && void add(file)}
      />
    </div>
  );
}

/** One built-in type in the list: on or off for the whole site. */
function NativeTypeRow({ id, title, off, onChanged }: { id: string; title: string; off: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const toggle = async (on: boolean): Promise<void> => {
    setBusy(true);
    try {
      await siteTypes.setBuiltinEnabled(id, on);
      toast.add({ title: t(on ? 'siteTypeTurnedOn' : 'siteTypeTurnedOff', { name: title }) });
      onChanged();
    } catch (error) {
      errorToast(t('siteTypeCouldNot', { error: errorText(error) }));
    }
    setBusy(false);
  };
  return (
    <Item data-builtin-type={id}>
      <ItemMedia>
        <SettingsTypeIcon id={id} builtin />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>
          {title}
          {off && <Badge>{t('siteTypeOff')}</Badge>}
        </ItemTitle>
        <ItemDescription>{t('siteTypeNative')}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <span data-builtin-type-switch={id}>
          <SwitchInput checked={!off} disabled={busy} aria-label={t('siteTypeEnabled', { name: title })} onChange={(on) => void toggle(on)} />
        </span>
        {/* Keeps the switches in one column with the rows that have a menu. */}
        <span aria-hidden="true" className="size-8" />
      </ItemActions>
    </Item>
  );
}

type TypeFilter = 'all' | 'added' | 'native';

/**
 * Settings → Types on a site with published types: "New type", search, and one list of the added and built-in types
 * (a site admin is given the built-in ones), and publishing from a computer, folded away.
 */
function TypesSection({ builtin }: { builtin: HomeCloud['builtinTypes'] }) {
  const [result, setResult] = useState<SiteTypesResult | null>(null);
  const [error, setError] = useState('');
  const load = (): void => void siteTypes.list().then(setResult, (e: unknown) => setError(errorText(e)));
  useEffect(load, []);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TypeFilter>('all');
  const builtins = builtin && <BuiltinTypesSection types={builtin} />;
  if (error || !result) {
    return (
      <div className="oa-set-stack">
        <SettingsNote {...(error ? { tone: 'danger' as const } : {})}>{error || t('loading')}</SettingsNote>
        {builtins}
      </div>
    );
  }
  const canUpload = !!homeBoot.cloud?.siteAdmin && result.publish.allowed;
  const wanted = query.trim().toLocaleLowerCase();
  const matches = (...texts: string[]): boolean => !wanted || texts.some((text) => text.toLocaleLowerCase().includes(wanted));
  const added = filter === 'native' ? [] : result.types.filter((type) => matches(type.name, type.id, type.description));
  const native = filter === 'added' ? [] : (builtin ?? []).filter(({ id, title }) => matches(title, id));
  const counts: Record<TypeFilter, number> = { all: result.types.length + (builtin?.length ?? 0), added: result.types.length, native: builtin?.length ?? 0 };
  const labels = { all: 'siteTypeFilterAll', added: 'siteTypeFilterAdded', native: 'siteTypeFilterNative' } as const;
  return (
    <div data-home-site-types="" className="oa-set-stack">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-muted" />
          <Input type="search" className="pl-8" value={query} placeholder={t('siteTypeSearch')} aria-label={t('siteTypeSearch')} data-type-search="" onChange={(event) => setQuery(event.target.value)} />
        </div>
        {result.publish.allowed && <NewType canUpload={canUpload} onAdded={load} />}
      </div>
      {builtin && (
        <div className="self-start">
          <SettingsSegmented<TypeFilter>
            aria-label={t('types')}
            value={filter}
            options={(['all', 'added', 'native'] as const).map((value) => ({ value, label: `${t(labels[value])} (${counts[value]})` }))}
            onChange={setFilter}
          />
        </div>
      )}
      <ItemGroup data-type-list="">
        {added.map((type) => (
          <SiteTypeRow key={type.uid} type={type} onChanged={load} />
        ))}
        {native.map(({ id, title }) => (
          <NativeTypeRow key={id} id={id} title={title} off={!!result.builtinOff?.includes(id)} onChanged={load} />
        ))}
        {!added.length && !native.length && (
          <Item className="flex-col gap-1 py-8 text-center">
            <ItemTitle>{wanted || filter === 'native' || result.types.length ? t('siteTypeNoMatch') : t('siteTypesEmptyTitle')}</ItemTitle>
            {!wanted && !result.types.length && <div className="text-xs text-fg-muted">{t(canUpload ? 'siteTypesEmptyAdd' : 'siteTypesEmpty')}</div>}
          </Item>
        )}
      </ItemGroup>
      <details className="oa-site-advanced">
        <summary>{t('siteTypesFromComputer')}</summary>
        <SettingsNote>
          {sentences(t('siteTypesNote'), result.publish.allowed ? t('siteTypesYouMayPublish') : result.publish.refusal ? t('siteTypesNoPublish', { why: result.publish.refusal }) : null)}
        </SettingsNote>
      </details>
    </div>
  );
}

/** One trashed artifact: its title, type, when it went to the trash, Restore and (its owner's) Delete forever. */
function TrashItem({ row }: { row: TrashRow }) {
  const unsupported = useHome((state) => state.purgeUnsupported);
  return (
    <SettingsRow
      data-home-trashed={row.id}
      label={row.title}
      hint={
        <>
          <span className="oa-set-tag">{row.typeTitle}</span> {row.when.kind === 'trashed' ? t('trashedWhen', { when: ago(row.when.at) }) : t('updated', { when: ago(row.when.at) })}
        </>
      }
    >
      {row.mine && (
        <>
          <SettingsButton onClick={() => void restoreTrashed(row, () => void siteStore.getState().reload())}>{t('restore')}</SettingsButton>
          {offersPurge(row, unsupported) && (
            <SettingsButton variant="danger" onClick={() => useHome.getState().setPurging({ id: row.id, title: row.title })}>
              {t('deleteForever')}
            </SettingsButton>
          )}
        </>
      )}
    </SettingsRow>
  );
}

/** Settings → Trash: what is in it (read again when the library changes), and how long it stays when the site says. */
function TrashSection() {
  const trash = useHome((state) => state.trash);
  const failed = useHome((state) => state.trashError);
  const note = useHome((state) => state.trashNote);
  const changes = usePage((s) => s.changes);
  useEffect(() => {
    void loadTrash();
  }, [changes]);
  // A result belongs to the visit of the section it was said in.
  useEffect(() => () => useHome.getState().setTrashNote(null), []);
  const kept = keepNote(homeBoot.cloud?.trashDays);
  const rows = trash === null ? null : trashRows(trash);
  return (
    <div data-home-trash="" className="oa-set-stack">
      <SettingsNote>
        {sentences(t('trashNote'), kept && t(kept.key, kept.vars))}
      </SettingsNote>
      {note && (
        <SettingsNote tone={note.tone} {...(note.tone === 'success' ? { role: 'status' } : {})}>
          {t(note.said.key, note.said.vars)}
        </SettingsNote>
      )}
      {failed && <SettingsNote tone="danger">{t('couldNotLoad', { error: failed })}</SettingsNote>}
      {rows === null ? (
        failed ? null : <SettingsNote>{t('loading')}</SettingsNote>
      ) : (
        <SettingsGroup>{rows.length ? rows.map((row) => <TrashItem key={row.id} row={row} />) : <SettingsRow hint={t('trashEmpty')} />}</SettingsGroup>
      )}
    </div>
  );
}

/** "Delete forever?": says it cannot be undone and that the people it was shared with lose it. Cancel has the keyboard. */
export function PurgeDialog() {
  const purging = useHome((state) => state.purging);
  if (!purging) return null;
  const close = (): void => useHome.getState().setPurging(null);
  const title = t('purgeTitle', { title: purging.title });
  return (
    <Dialog label={title} onClose={close}>
      <h2>{title}</h2>
      <p>{t('purgeBody')}</p>
      <div className="oa-dialog-actions">
        <button type="button" className="oa-btn" onClick={close}>
          {t('cancel')}
        </button>
        <button
          type="button"
          className="oa-btn"
          data-danger="true"
          onClick={() => {
            void purgeTrashed(purging);
            close();
          }}
        >
          {t('deleteForever')}
        </button>
      </div>
    </Dialog>
  );
}

const ICON = { size: 16, strokeWidth: 1.6, 'aria-hidden': true } as const;

/** The Settings tab's sections on a site, in the order `siteSections` gives them. */
export function siteSettingsSections(sections: readonly SiteSection[]): SettingsSectionEntry[] {
  return sections.map((section): SettingsSectionEntry => {
    switch (section) {
      case 'types': {
        const builtin = homeBoot.cloud?.builtinTypes;
        const published = !!homeBoot.cloud?.siteTypes;
        const oneDomain = builtin?.some(({ id }) => id === 'page') ? 'siteTypesOneDomainPages' : 'siteTypesOneDomain';
        return {
          id: 'types',
          label: t('types'),
          icon: <Shapes {...ICON} />,
          description: t(!published ? oneDomain : builtin ? 'siteTypesAllSub' : 'siteTypesSub'),
          render: () => (published ? <TypesSection builtin={builtin} /> : builtin && <BuiltinTypesSection types={builtin} />),
        };
      }
      case 'default-folder':
        return { id: section, label: t('defaultFolder'), icon: <FolderInput {...ICON} />, description: t('defaultFolderSub'), render: () => <DefaultFolder /> };
      case 'members':
        return { id: section, label: t('people'), icon: <Users {...ICON} />, description: t('peopleSub'), render: () => <Members /> };
      case 'account':
        return { id: section, label: t('account'), icon: <CircleUserRound {...ICON} />, description: t('accountSub'), render: () => <AccountSettings /> };
      case 'trash':
        return { id: 'trash', label: t('trash'), icon: <Trash2 {...ICON} />, description: t('trashSub'), render: () => <TrashSection /> };
      default:
        return section;
    }
  });
}
