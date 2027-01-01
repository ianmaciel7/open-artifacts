/**
 * A site's own sections of the library page's Settings tab, drawn with the page's settings blocks: Types (the published
 * catalog or a one-domain site's built-in editors for admins), Default folder, Members, Account and Trash
 * (Restore, and the owner's Delete forever after a confirmation; how long the site keeps it). The models of this browser
 * are the page's shared sections (site-library.ts's `siteSettings`). Every result is a line in its section.
 */

import {
  Dialog,
  Menu,
  SettingsGroup,
  SettingsNote,
  SettingsRow,
  SettingsTypeIcon,
  SettingsButton,
  SettingsSegmented,
  SettingsSwitch,
  usePage,
  type SettingsSectionEntry,
} from '@openhandoff/library-page';
import type { LinkSiteType, SiteTypesResult, SiteTypeVisibility } from '@openhandoff/protocol';
import { CircleUserRound, FolderInput, Shapes, Trash2, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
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

type Note = { tone: 'success' | 'danger'; text: string } | null;

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Two sentences in a row: a space between them in English, none in Chinese. */
const sentences = (...parts: readonly (string | null | undefined)[]): string => parts.filter(Boolean).join(locale.startsWith('zh') ? '' : ' ');

/** Who published a type, in words. */
export const publisherName = (type: Pick<LinkSiteType, 'publisher'>): string => type.publisher.name ?? t('siteTypeUnnamedPublisher');

/** One type of the site: its name (a link to its page), version, who sees it, what it is, who published it when. */
function SiteTypeRow({ type, onChanged, onSaid }: { type: LinkSiteType; onChanged: () => void; onSaid: (note: Note) => void }) {
  const manages = type.mine || !!homeBoot.cloud?.siteAdmin;
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [confirm, setConfirm] = useState(false);
  const close = useCallback(() => setMenu(null), []);
  const run = async (change: () => Promise<Note>): Promise<void> => {
    setMenu(null);
    setConfirm(false);
    setBusy(true);
    onSaid(null);
    try {
      onSaid(await change());
      onChanged();
    } catch (error) {
      onSaid({ tone: 'danger', text: t('siteTypeCouldNot', { error: errorText(error) }) });
    }
    setBusy(false);
  };
  const toggle = (on: boolean): void => void run(async () => (await siteTypes.setEnabled(type.id, on), { tone: 'success', text: t(on ? 'siteTypeTurnedOn' : 'siteTypeTurnedOff', { name: type.name }) }));
  const see = (visibility: SiteTypeVisibility): void => void run(async () => (await siteTypes.setVisibility(type.id, visibility), null));
  const remove = (): void =>
    void run(async () => {
      const out = await siteTypes.unpublish(type.id);
      return { tone: 'success', text: out.removed ? t('siteTypeRemoved', { name: type.name }) : t('siteTypeDelistedNow', { name: type.name, count: out.artifacts }) };
    });
  return (
    <SettingsRow
      data-site-type-row={type.id}
      label={
        <>
          <SettingsTypeIcon id={type.id} builtin={false} />{' '}
          <a href={typePageHref(type.id)} data-site-type={type.id} className="oa-set-link">
            {type.name}
          </a>{' '}
          <span className="oa-set-tag">v{type.version}</span> <span className="oa-set-tag">{t(VISIBILITY_LABEL[type.visibility])}</span>
          {type.unpublished && (
            <>
              {' '}
              <span className="oa-set-tag" data-tone="warning">
                {t('siteTypeOff')}
              </span>
            </>
          )}
        </>
      }
      hint={type.description || undefined}
      detail={<span className="oa-set-hint">{t('siteTypeBy', { name: publisherName(type), when: type.updatedAt ? ago(type.updatedAt) : '' })}</span>}
    >
      {manages && (
        <>
          <SettingsSwitch checked={!type.unpublished} disabled={busy} aria-label={t('siteTypeEnabled', { name: type.name })} data-site-type-switch={type.id} onChange={toggle} />
          <button
            type="button"
            className="oa-btn oa-site-type-more"
            disabled={busy}
            aria-haspopup="menu"
            aria-expanded={!!menu}
            aria-label={t('siteTypeMore', { name: type.name })}
            data-site-type-more={type.id}
            onClick={(event) => setMenu(menu ? null : event.currentTarget)}
          >
            ⋯
          </button>
          {menu && (
            <Menu anchor={menu} label={t('siteTypeMore', { name: type.name })} onClose={close}>
              {!type.unpublished && (
                <>
                  <div className="oa-site-menu-title">{t('siteTypeWhoSees')}</div>
                  {(['private', 'link', 'site'] as const).map((value) => (
                    <button key={value} type="button" className="oa-menu-item" role="menuitemradio" aria-checked={type.visibility === value} onClick={() => (value === type.visibility ? setMenu(null) : see(value))}>
                      <span className="oa-menu-label">{t(VISIBILITY_LABEL[value])}</span>
                      {type.visibility === value && <span aria-hidden="true">✓</span>}
                    </button>
                  ))}
                </>
              )}
              <button
                type="button"
                className="oa-menu-item oa-site-menu-danger"
                role="menuitem"
                onClick={() => {
                  setMenu(null);
                  setConfirm(true);
                }}
              >
                <span className="oa-menu-label">{t('siteTypeDelete')}</span>
              </button>
            </Menu>
          )}
          {confirm && (
            <Dialog label={t('siteTypeDeleteTitle', { name: type.name })} onClose={() => setConfirm(false)}>
              <h2>{t('siteTypeDeleteTitle', { name: type.name })}</h2>
              <p>{t('siteTypeDeleteBody')}</p>
              <div className="oa-dialog-actions">
                <button type="button" className="oa-btn" onClick={() => setConfirm(false)}>
                  {t('cancel')}
                </button>
                <button type="button" className="oa-btn" data-danger="true" onClick={remove}>
                  {t('siteTypeDelete')}
                </button>
              </div>
            </Dialog>
          )}
        </>
      )}
    </SettingsRow>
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
function CreateTypeDialog({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const prompt = t('siteTypeCreatePrompt', { site: location.origin });
  return (
    <Dialog label={t('siteTypeNewAgent')} onClose={onClose}>
      <h2>{t('siteTypeNewAgent')}</h2>
      <p>{t('siteTypeCreateBody')}</p>
      <pre className="oa-site-prompt">{prompt}</pre>
      {copied !== null && <p role="status">{t(copied ? 'siteTypeCopied' : 'siteTypeCopyFailed')}</p>}
      <div className="oa-dialog-actions">
        <button type="button" className="oa-btn" onClick={onClose}>
          {t('cancel')}
        </button>
        <button type="button" className="oa-btn" onClick={() => void copyText(prompt).then(setCopied)}>
          {t('siteTypeCopy')}
        </button>
      </div>
    </Dialog>
  );
}

/** "New type": make one with your own agent, or (an admin) upload its .zip, after a warning: its pages run code. */
function NewType({ canUpload, onAdded, onSaid }: { canUpload: boolean; onAdded: () => void; onSaid: (note: Note) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [creating, setCreating] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => setMenu(null), []);
  const add = async (chosen: File): Promise<void> => {
    setBusy(true);
    try {
      const type = await siteTypes.upload(chosen);
      onSaid({ tone: 'success', text: t(type.visibility === 'private' ? 'siteTypeAdded' : 'siteTypeNewVersion', { name: type.name }) });
      onAdded();
    } catch (error) {
      onSaid({ tone: 'danger', text: errorText(error) });
    }
    setBusy(false);
    setFile(null);
  };
  return (
    <div data-add-type="" className="oa-site-types-new">
      <SettingsButton variant="primary" disabled={busy} aria-haspopup="menu" aria-expanded={!!menu} data-new-type="" onClick={(event) => setMenu(menu ? null : event.currentTarget)}>
        {t('siteTypeNew')} ▾
      </SettingsButton>
      {menu && (
        <Menu anchor={menu} label={t('siteTypeNew')} onClose={close}>
          <button
            type="button"
            className="oa-menu-item"
            role="menuitem"
            data-create-type=""
            onClick={() => {
              setMenu(null);
              setCreating(true);
            }}
          >
            <span className="oa-menu-label">{t('siteTypeNewAgent')}</span>
          </button>
          {canUpload && (
            <button
              type="button"
              className="oa-menu-item"
              role="menuitem"
              data-upload-type=""
              onClick={() => {
                setMenu(null);
                onSaid(null);
                input.current?.click();
              }}
            >
              <span className="oa-menu-label">{t('siteTypeNewZip')}</span>
            </button>
          )}
        </Menu>
      )}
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
      {creating && <CreateTypeDialog onClose={() => setCreating(false)} />}
      {file && (
        <Dialog label={t('siteTypeAddTitle', { name: file.name })} onClose={() => !busy && setFile(null)}>
          <h2>{t('siteTypeAddTitle', { name: file.name })}</h2>
          <p>{t('siteTypeAddWarning')}</p>
          <p>{t('siteTypeAddHint')}</p>
          <div className="oa-dialog-actions">
            <button type="button" className="oa-btn" disabled={busy} onClick={() => setFile(null)}>
              {t('cancel')}
            </button>
            <button type="button" className="oa-btn" disabled={busy} onClick={() => void add(file)}>
              {t('siteTypeAdd')}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** One built-in editor in the list: always there, nothing to change. */
function NativeTypeRow({ id, title }: { id: string; title: string }) {
  return (
    <SettingsRow
      data-builtin-type={id}
      label={
        <>
          <SettingsTypeIcon id={id} builtin /> {title} <span className="oa-set-tag">{t('siteTypeNative')}</span>
        </>
      }
    >
      <span className="oa-set-hint">{t('siteTypeAlwaysOn')}</span>
    </SettingsRow>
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
  const [said, setSaid] = useState<Note>(null);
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
      {result.publish.allowed && <NewType canUpload={canUpload} onAdded={load} onSaid={setSaid} />}
      <input type="search" className="oa-set-input" value={query} placeholder={t('siteTypeSearch')} aria-label={t('siteTypeSearch')} data-type-search="" onChange={(event) => setQuery(event.target.value)} />
      {builtin && (
        <SettingsSegmented<TypeFilter>
          aria-label={t('types')}
          value={filter}
          options={(['all', 'added', 'native'] as const).map((value) => ({ value, label: `${t(labels[value])} (${counts[value]})` }))}
          onChange={setFilter}
        />
      )}
      {said && (
        <SettingsNote tone={said.tone} {...(said.tone === 'success' ? { role: 'status' } : {})}>
          {said.text}
        </SettingsNote>
      )}
      <SettingsGroup data-type-list="">
        {added.map((type) => (
          <SiteTypeRow key={type.uid} type={type} onChanged={load} onSaid={setSaid} />
        ))}
        {native.map(({ id, title }) => (
          <NativeTypeRow key={id} id={id} title={title} />
        ))}
        {!added.length && !native.length && (
          <SettingsRow
            label={wanted || filter === 'native' || result.types.length ? t('siteTypeNoMatch') : t('siteTypesEmptyTitle')}
            hint={wanted || result.types.length ? undefined : t(canUpload ? 'siteTypesEmptyAdd' : 'siteTypesEmpty')}
          />
        )}
      </SettingsGroup>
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
