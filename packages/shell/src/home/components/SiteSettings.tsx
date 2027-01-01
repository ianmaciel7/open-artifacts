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
  usePage,
  type SettingsSectionEntry,
} from '@openhandoff/library-page';
import type { LinkSiteType, SiteTypesResult, SiteTypeVisibility } from '@openhandoff/protocol';
import { CircleUserRound, FolderInput, Shapes, Trash2, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { HomeCloud } from '../../lib/cloud.ts';
import { ago } from '../../lib/format.ts';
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

/** One type of the site: its name (a link to its page), version, who sees it, what it is, who published it when. */
function SiteTypeRow({ type }: { type: LinkSiteType }) {
  return (
    <SettingsRow
      data-site-type-row={type.id}
      label={
        <>
          <a href={typePageHref(type.id)} data-site-type={type.id} className="oa-set-link">
            {type.name}
          </a>{' '}
          <span className="oa-set-tag">v{type.version}</span> <span className="oa-set-tag">{t(VISIBILITY_LABEL[type.visibility])}</span>
          {type.unpublished && (
            <>
              {' '}
              <span className="oa-set-tag" data-tone="warning">
                {t('siteTypeDelisted')}
              </span>
            </>
          )}
        </>
      }
      hint={type.description || undefined}
      detail={<span className="oa-set-hint">{t('siteTypeBy', { name: publisherName(type), when: type.updatedAt ? ago(type.updatedAt) : '' })}</span>}
    />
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

/** An admin adds a type package (.zip) from the browser, after a warning: its pages run code. */
function AddTypeRow({ onAdded }: { onAdded: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const add = async (chosen: File): Promise<void> => {
    setBusy(true);
    try {
      const type = await siteTypes.upload(chosen);
      setNote({ tone: 'success', text: t(type.visibility === 'private' ? 'siteTypeAdded' : 'siteTypeNewVersion', { name: type.name }) });
      onAdded();
    } catch (error) {
      setNote({ tone: 'danger', text: errorText(error) });
    }
    setBusy(false);
    setFile(null);
  };
  return (
    <>
      <SettingsGroup>
        <SettingsRow data-add-type="" label={t('siteTypeAdd')} hint={t('siteTypeAddHint')}>
          <SettingsButton disabled={busy} onClick={() => input.current?.click()}>
            {t('siteTypeChoose')}
          </SettingsButton>
          <input
            ref={input}
            type="file"
            accept=".zip,.oatype"
            hidden
            onChange={(event) => {
              setNote(null);
              setFile(event.target.files?.[0] ?? null);
              event.target.value = '';
            }}
          />
        </SettingsRow>
      </SettingsGroup>
      {note && (
        <SettingsNote tone={note.tone} {...(note.tone === 'success' ? { role: 'status' } : {})}>
          {note.text}
        </SettingsNote>
      )}
      {file && (
        <Dialog label={t('siteTypeAddTitle', { name: file.name })} onClose={() => !busy && setFile(null)}>
          <h2>{t('siteTypeAddTitle', { name: file.name })}</h2>
          <p>{t('siteTypeAddWarning')}</p>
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
    </>
  );
}

/**
 * Settings → Types on a site with published types: Add type (a site admin), the added types, the built-in ones, and
 * publishing from a computer, folded away.
 */
function TypesSection({ builtin }: { builtin: HomeCloud['builtinTypes'] }) {
  const [result, setResult] = useState<SiteTypesResult | null>(null);
  const [error, setError] = useState('');
  const load = (): void => void siteTypes.list().then(setResult, (e: unknown) => setError(errorText(e)));
  useEffect(load, []);
  const builtins = builtin && <BuiltinTypesSection types={builtin} />;
  if (error || !result) {
    return (
      <div className="oa-set-stack">
        <SettingsNote {...(error ? { tone: 'danger' as const } : {})}>{error || t('loading')}</SettingsNote>
        {builtins}
      </div>
    );
  }
  const canAdd = !!homeBoot.cloud?.siteAdmin && result.publish.allowed;
  return (
    <div data-home-site-types="" className="oa-set-stack">
      {canAdd && <AddTypeRow onAdded={load} />}
      <SettingsGroup title={t('siteTypesPublished')}>
        {result.types.length ? (
          result.types.map((type) => <SiteTypeRow key={type.uid} type={type} />)
        ) : (
          <SettingsRow label={t('siteTypesEmptyTitle')} hint={t(canAdd ? 'siteTypesEmptyAdd' : 'siteTypesEmpty')} />
        )}
      </SettingsGroup>
      {builtins}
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
