/**
 * Settings → Members, for site admins: everyone with access, pending invites and removed people in one list, with each
 * one's actions behind "⋯". No e-mail is sent; the admin passes the sign-in link on.
 */
import { Dialog, Menu, SettingsButton, SettingsGroup, SettingsNote, SettingsRow } from '@openhandoff/library-page';
import { Ellipsis } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Avatar } from '../../components/Account.tsx';
import { answerOf, ApiError } from '../../lib/api.ts';
import { t, type MessageKey } from '../../lib/i18n.ts';

interface Person {
  id: string;
  name: string;
  email: string | null;
  avatar: string | null;
  admin: boolean;
  you: boolean;
}

interface Members {
  invitesWork: boolean;
  people: Person[];
  invites: { email: string }[];
  removed: Person[];
}

/** A list longer than this gets a search field. */
const SEARCH_FROM = 8;

async function post<T>(action: string, body: Record<string, string>): Promise<T> {
  const response = await fetch(`/api/open-handoff.admin.${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
  });
  return answerOf<T>(response);
}

const get = async (): Promise<Members> => answerOf<Members>(await fetch('/api/open-handoff.admin.people', { redirect: 'error' }));

function failure(error: unknown): MessageKey {
  if (error instanceof ApiError) {
    if (error.status === 400) return 'peopleInvalid';
    if (error.status === 403) return 'peopleForbidden';
    if (error.status === 409) return 'peopleAlready';
  }
  return 'peopleFailed';
}

const copyLink = (): Promise<void> => navigator.clipboard.writeText(`${location.origin}/auth/sign-in`);

type Action = { name: string; label: string; danger?: boolean; run(): void };

/** The "⋯" of one row. */
function RowMenu({ who, actions }: { who: string; actions: Action[] }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const label = t('peopleActions', { name: who });
  return (
    <>
      <SettingsButton
        variant="quiet"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        data-member-menu={who}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      >
        <Ellipsis size={16} aria-hidden />
      </SettingsButton>
      {anchor && (
        <Menu anchor={anchor} label={label} onClose={close}>
          {actions.map((action) => (
            <button
              key={action.name}
              type="button"
              className="oa-menu-item"
              role="menuitem"
              data-action={action.name}
              {...(action.danger ? { 'data-danger': 'true' } : {})}
              onClick={() => {
                close();
                action.run();
              }}
            >
              <span className="oa-menu-label">{action.label}</span>
            </button>
          ))}
        </Menu>
      )}
    </>
  );
}

/** One line of the list: avatar, name over a second line, then the role and the actions. */
function MemberRow({ id, name, you, detail, avatar, tag, actions }: { id: string; name: string; you?: boolean; detail?: string | undefined; avatar?: string | null; tag?: string | undefined; actions?: Action[] }) {
  return (
    <SettingsRow
      data-person={id}
      style={{ flexWrap: 'nowrap' }}
      label={
        <span className="flex min-w-0 items-center gap-3">
          <Avatar id={id} name={name} avatar={avatar ?? undefined} size={32} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate">
              <bdi>{name}</bdi>
              {you && ` (${t('peopleYou')})`}
            </span>
            {detail && <span className="oa-set-hint truncate">{detail}</span>}
          </span>
        </span>
      }
    >
      {tag && <span className="oa-set-tag">{tag}</span>}
      {actions && <RowMenu who={name} actions={actions} />}
    </SettingsRow>
  );
}

type Asking = { kind: 'invite' } | { kind: 'remove'; email: string; pending: boolean } | { kind: 'sign-out'; person: Person };

export function Members() {
  const [list, setList] = useState<Members | null>(null);
  const [query, setQuery] = useState('');
  const [asking, setAsking] = useState<Asking | null>(null);
  const [email, setEmail] = useState('');
  const [invited, setInvited] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [done, setDone] = useState('');

  const load = () => get().then(setList, (e: unknown) => setError(failure(e)));
  useEffect(() => {
    void load();
  }, []);

  const ask = (next: Asking | null) => {
    setAsking(next);
    setError(null);
    setDone('');
    setEmail('');
    setInvited('');
    setCopied(false);
  };
  const close = () => {
    if (!busy) ask(null);
  };

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(failure(e));
    } finally {
      await load();
      setBusy(false);
    }
  }

  const invite = (address: string) =>
    run(async () => {
      await post('people.invite', { email: address });
      setAsking({ kind: 'invite' });
      setInvited(address);
      setCopied(false);
    });
  const copy = () => void copyLink().then(() => (setCopied(true), setDone(t('peopleCopied'))));

  const shown = (text: string): boolean => text.toLowerCase().includes(query.trim().toLowerCase());
  const person = (p: Person): boolean => shown(`${p.name} ${p.email ?? ''}`);
  const active = list?.people.filter(person) ?? [];
  const pending = list?.invites.filter((i) => shown(i.email)) ?? [];
  const removed = list?.removed.filter(person) ?? [];
  const total = list ? list.people.length + list.invites.length + list.removed.length : 0;

  return (
    <div className="oa-set-stack" data-members="">
      <div className="flex items-center justify-end gap-2">
        {total > SEARCH_FROM && (
          <input type="search" className="oa-set-input min-w-0 flex-1" aria-label={t('peopleSearch')} placeholder={t('peopleSearch')} value={query} onChange={(event) => setQuery(event.target.value)} />
        )}
        {list?.invitesWork && (
          <SettingsButton variant="primary" data-invite-open="" onClick={() => ask({ kind: 'invite' })}>
            {t('peopleInvite')}
          </SettingsButton>
        )}
      </div>
      {list && !list.invitesWork && <SettingsNote>{t('peopleClosed')}</SettingsNote>}
      {error && !asking && <SettingsNote tone="danger">{t(error)}</SettingsNote>}
      {done && (
        <SettingsNote tone="success" role="status" data-members-done="">
          {done}
        </SettingsNote>
      )}
      {!list ? (
        error ? null : <SettingsNote>{t('loading')}</SettingsNote>
      ) : (
        <>
          {active.length + pending.length > 0 ? (
            <SettingsGroup>
              {active.map((p) => (
                <MemberRow
                  key={p.id}
                  id={p.id}
                  name={p.name}
                  you={p.you}
                  detail={p.email ?? undefined}
                  avatar={p.avatar}
                  tag={t(p.admin ? 'peopleAdmin' : 'peopleMember')}
                  {...(!p.admin && !p.you
                    ? {
                        actions: [
                          { name: 'sign-out', label: t('memberRevoke'), run: () => ask({ kind: 'sign-out', person: p }) },
                          // Removing goes by e-mail; signing out goes by account, so it stays for an account without one.
                          ...(p.email ? [{ name: 'remove', label: t('peopleRemove'), danger: true, run: () => ask({ kind: 'remove', email: p.email!, pending: false }) }] : []),
                        ],
                      }
                    : {})}
                />
              ))}
              {pending.map((i) => (
                <MemberRow
                  key={i.email}
                  id={i.email}
                  name={i.email}
                  detail={t('peoplePending')}
                  actions={[
                    { name: 'copy', label: t('peopleCopy'), run: copy },
                    { name: 'cancel', label: t('peopleCancelInvite'), danger: true, run: () => ask({ kind: 'remove', email: i.email, pending: true }) },
                  ]}
                />
              ))}
            </SettingsGroup>
          ) : (
            query && removed.length === 0 && <SettingsNote>{t('peopleNoMatch')}</SettingsNote>
          )}
          {!query && list.people.length === 1 && list.invites.length === 0 && <SettingsNote>{t('peopleAlone')}</SettingsNote>}
          {removed.length > 0 && (
            <SettingsGroup title={t('peopleRemoved')}>
              {removed.map((p) => (
                <MemberRow
                  key={p.id}
                  id={p.id}
                  name={p.name}
                  detail={p.email ?? undefined}
                  avatar={p.avatar}
                  {...(p.email && list.invitesWork ? { actions: [{ name: 'restore', label: t('peopleRestore'), run: () => void invite(p.email!) }] } : {})}
                />
              ))}
            </SettingsGroup>
          )}
        </>
      )}

      {asking?.kind === 'invite' && (
        <Dialog label={t('peopleInviteTitle')} onClose={close}>
          <h2>{t('peopleInviteTitle')}</h2>
          {invited ? (
            <>
              <p role="status">{t('peopleInvited', { email: invited })}</p>
              <div className="oa-dialog-actions">
                <button type="button" className="oa-btn" onClick={close}>
                  {t('peopleDone')}
                </button>
                <button type="button" className="oa-btn" data-copy-link="" onClick={copy}>
                  {t(copied ? 'peopleCopied' : 'peopleCopy')}
                </button>
              </div>
            </>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (email.trim()) void invite(email.trim().toLowerCase());
              }}
            >
              <label htmlFor="people-email" className="oa-set-label">
                {t('peopleEmail')}
              </label>
              <input
                id="people-email"
                type="email"
                className="oa-set-input mt-1.5 w-full"
                autoFocus
                autoComplete="off"
                value={email}
                readOnly={busy}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError(null);
                }}
              />
              {error && <SettingsNote tone="danger">{t(error)}</SettingsNote>}
              <div className="oa-dialog-actions">
                <button type="button" className="oa-btn" disabled={busy} onClick={close}>
                  {t('cancel')}
                </button>
                <button type="submit" className="oa-btn" disabled={busy || !email.trim()}>
                  {t('peopleInvite')}
                </button>
              </div>
            </form>
          )}
        </Dialog>
      )}
      {asking?.kind === 'remove' && (
        <Dialog label={t(asking.pending ? 'peopleCancelTitle' : 'peopleRemoveTitle', { email: asking.email })} onClose={close}>
          <h2>{t(asking.pending ? 'peopleCancelTitle' : 'peopleRemoveTitle', { email: asking.email })}</h2>
          <p>{t(asking.pending ? 'peopleNote' : 'peopleRemoveBody')}</p>
          {error && <SettingsNote tone="danger">{t(error)}</SettingsNote>}
          <div className="oa-dialog-actions">
            <button type="button" className="oa-btn" disabled={busy} onClick={close}>
              {t('cancel')}
            </button>
            <button
              type="button"
              className="oa-btn"
              data-danger="true"
              data-confirm-remove=""
              disabled={busy}
              onClick={() => void run(async () => (await post('people.remove', { email: asking.email }), ask(null)))}
            >
              {t(asking.pending ? 'peopleCancelInvite' : 'peopleRemove')}
            </button>
          </div>
        </Dialog>
      )}
      {asking?.kind === 'sign-out' && (
        <Dialog label={t('memberConfirm')} onClose={close}>
          <h2>{t('memberConfirm')}</h2>
          <p>
            <strong>
              <bdi>{asking.person.name}</bdi>
            </strong>
            <br />
            <bdi>{asking.person.email}</bdi>
          </p>
          <p>{t('memberEffect')}</p>
          {error && <SettingsNote tone="danger">{t(error)}</SettingsNote>}
          <div className="oa-dialog-actions">
            <button type="button" className="oa-btn" disabled={busy} onClick={close}>
              {t('cancel')}
            </button>
            <button
              type="button"
              className="oa-btn"
              data-danger="true"
              data-revoke-member=""
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const ended = await post<{ sessions: number; tokens: number }>('sessions.revoke', { userId: asking.person.id });
                  ask(null);
                  setDone(t('memberEnded', ended));
                })
              }
            >
              {t('memberRevoke')}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
