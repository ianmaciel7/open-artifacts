/**
 * Settings → Account: the signed-in person's own sign-in methods, browser sessions and connected agents. Signing out
 * another session is immediate; signing out all of them and disconnecting an agent ask first.
 */
import { Dialog, SettingsButton, SettingsGroup, SettingsNote, SettingsRow } from '@openhandoff/library-page';
import { useEffect, useState } from 'react';
import { answerOf } from '../../lib/api.ts';
import { ago } from '../../lib/format.ts';
import { locale, t, type MessageKey } from '../../lib/i18n.ts';

interface AccountData {
  methods: { id: string; name: string; password?: 'set' | 'unset' }[];
  sessions: { id: string; device: string | null; seenAt: string; current: boolean }[];
  agents: { id: string; name: string; app: string | null; scopes: string[]; createdAt: string; usedAt: string | null }[];
}

const PATH = '/api/open-handoff.account';

const SCOPES: Record<string, MessageKey> = {
  'artifacts.read': 'accountScopeRead',
  'artifacts.write': 'accountScopeWrite',
  comments: 'accountScopeComments',
  'share.read': 'accountScopeShare',
};

const METHODS: Record<string, MessageKey> = { 'owner-key': 'accountOwnerKey', password: 'accountPassword' };

type Asking = { title: string; warning: string; confirm: string; action: string; body: Record<string, string> };

export function AccountSettings() {
  const [data, setData] = useState<AccountData | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = () =>
    fetch(PATH, { redirect: 'error', cache: 'no-store' })
      .then((response) => answerOf<AccountData>(response))
      .then(setData, () => setFailed(true));
  useEffect(() => {
    void load();
  }, []);

  const run = async (action: string, body: Record<string, string> = {}) => {
    setBusy(true);
    setFailed(false);
    try {
      await answerOf(await fetch(`${PATH}.${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), redirect: 'error' }));
    } catch {
      setFailed(true);
    }
    await load();
    setBusy(false);
    setAsking(null);
  };

  if (!data) return <SettingsNote tone={failed ? 'danger' : 'info'}>{failed ? t('accountFailed') : t('loading')}</SettingsNote>;
  const can = (scopes: string[]) => t('accountCan', { what: new Intl.ListFormat(locale).format(scopes.map((scope) => (SCOPES[scope] ? t(SCOPES[scope]) : scope))) });

  return (
    <div data-home-account="" className="oa-set-stack">
      {failed && <SettingsNote tone="danger">{t('accountFailed')}</SettingsNote>}
      <SettingsGroup title={t('accountMethods')}>
        {data.methods.map((method) => (
          <SettingsRow key={method.id} label={METHODS[method.id] ? t(METHODS[method.id]!) : method.name} hint={method.password === 'unset' ? t('accountNotSet') : undefined}>
            {method.password && (
              <a className="oa-set-btn" data-variant="default" href="/auth/password/set">
                {t(method.password === 'set' ? 'accountChangePassword' : 'accountSetPassword')}
              </a>
            )}
          </SettingsRow>
        ))}
      </SettingsGroup>
      <SettingsGroup title={t('accountSessions')}>
        {data.sessions.map((session) => {
          const device = session.device ?? t('accountUnknownDevice');
          return (
            <SettingsRow
              key={session.id}
              data-session={session.current ? 'current' : 'other'}
              label={
                <>
                  {device} {session.current && <span className="oa-set-tag">{t('accountThisDevice')}</span>}
                </>
              }
              hint={t('accountActive', { when: ago(session.seenAt) })}
            >
              {!session.current && (
                <SettingsButton disabled={busy} aria-label={`${t('signOut')}: ${device}`} onClick={() => void run('signOut', { id: session.id })}>
                  {t('signOut')}
                </SettingsButton>
              )}
            </SettingsRow>
          );
        })}
        {data.sessions.length > 1 && (
          <SettingsRow label={t('accountSignOutOthers')}>
            <SettingsButton
              variant="danger"
              onClick={() => setAsking({ title: t('accountSignOutOthers'), warning: t('accountSignOutOthersWarning'), confirm: t('signOut'), action: 'signOutOthers', body: {} })}
            >
              {t('signOut')}
            </SettingsButton>
          </SettingsRow>
        )}
      </SettingsGroup>
      <SettingsGroup title={t('accountAgents')}>
        {data.agents.length === 0 && <SettingsRow hint={t('accountNoAgents')} />}
        {data.agents.map((agent) => (
          <SettingsRow
            key={agent.id}
            data-agent={agent.id}
            label={agent.name}
            hint={[
              agent.app,
              can(agent.scopes),
              t('accountConnected', { when: ago(agent.createdAt) }),
              agent.usedAt ? t('accountUsed', { when: ago(agent.usedAt) }) : t('accountNeverUsed'),
            ]
              .filter(Boolean)
              .join(' · ')}
          >
            <SettingsButton
              variant="danger"
              aria-label={`${t('accountDisconnect')}: ${agent.name}`}
              onClick={() =>
                setAsking({ title: t('accountDisconnect'), warning: t('accountDisconnectWarning', { name: agent.name }), confirm: t('accountDisconnect'), action: 'disconnect', body: { id: agent.id } })
              }
            >
              {t('accountDisconnect')}
            </SettingsButton>
          </SettingsRow>
        ))}
      </SettingsGroup>
      {asking && (
        <Dialog label={asking.title} onClose={() => !busy && setAsking(null)}>
          <h2>{asking.title}</h2>
          <p>{asking.warning}</p>
          <div className="oa-dialog-actions">
            <button type="button" className="oa-btn" disabled={busy} onClick={() => setAsking(null)}>
              {t('cancel')}
            </button>
            <button type="button" className="oa-btn" data-danger="true" disabled={busy} onClick={() => void run(asking.action, asking.body)}>
              {asking.confirm}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
