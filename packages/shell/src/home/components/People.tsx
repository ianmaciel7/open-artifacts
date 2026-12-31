/** Site settings for admins: who can sign in. No e-mail is sent; the admin passes the sign-in link on. */
import { Dialog, SettingsButton, SettingsGroup, SettingsNote, SettingsRow } from '@openhandoff/library-page';
import { useEffect, useState } from 'react';
import { answerOf, ApiError } from '../../lib/api.ts';
import { t, type MessageKey } from '../../lib/i18n.ts';

interface Person {
  id: string;
  name: string;
  email: string | null;
  admin: boolean;
  you: boolean;
}

interface People {
  invitesWork: boolean;
  people: Person[];
  invites: { email: string }[];
}

const PATH = '/api/open-handoff.admin.people';

const get = async (): Promise<People> => answerOf<People>(await fetch(PATH, { redirect: 'error' }));

async function post(action: 'invite' | 'remove', email: string): Promise<void> {
  const response = await fetch(`${PATH}.${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
    redirect: 'error',
  });
  await answerOf(response);
}

function failure(error: unknown): MessageKey {
  if (error instanceof ApiError) {
    if (error.status === 400) return 'peopleInvalid';
    if (error.status === 403) return 'peopleForbidden';
    if (error.status === 409) return 'peopleAlready';
  }
  return 'peopleFailed';
}

export function People() {
  const [list, setList] = useState<People | null>(null);
  const [email, setEmail] = useState('');
  const [invited, setInvited] = useState('');
  const [copied, setCopied] = useState(false);
  const [removing, setRemoving] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const load = () => get().then(setList, (e: unknown) => setError(failure(e)));
  useEffect(() => {
    void load();
  }, []);

  async function change(action: 'invite' | 'remove', address: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setInvited('');
    setCopied(false);
    try {
      await post(action, address);
      if (action === 'invite') {
        setInvited(address);
        setEmail('');
      }
    } catch (e) {
      setError(failure(e));
    } finally {
      await load();
      setRemoving('');
      setBusy(false);
    }
  }

  const close = () => {
    if (!busy) setRemoving('');
  };
  const remove = (address: string) => (
    <SettingsButton variant="danger" disabled={busy} data-remove-person={address} onClick={() => setRemoving(address)}>
      {t('peopleRemove')}
    </SettingsButton>
  );

  return (
    <div className="oa-set-stack" data-people="">
      {list && !list.invitesWork ? (
        <SettingsNote>{t('peopleClosed')}</SettingsNote>
      ) : (
        <SettingsGroup>
          <form
            className="oa-set-row"
            onSubmit={(event) => {
              event.preventDefault();
              if (email.trim()) void change('invite', email.trim().toLowerCase());
            }}
          >
            <div className="oa-set-form">
              <label htmlFor="people-email" className="oa-set-label">
                {t('peopleEmail')}
              </label>
              <div className="oa-set-inline-field">
                <input
                  id="people-email"
                  type="email"
                  className="oa-set-input"
                  value={email}
                  autoComplete="off"
                  readOnly={busy}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setError(null);
                  }}
                />
                <SettingsButton type="submit" disabled={busy || !email.trim()}>
                  {t('peopleInvite')}
                </SettingsButton>
              </div>
              {invited && (
                <SettingsNote tone="success" role="status">
                  {t('peopleInvited', { email: invited })}{' '}
                  <SettingsButton onClick={() => void navigator.clipboard.writeText(`${location.origin}/auth/sign-in`).then(() => setCopied(true))}>
                    {t(copied ? 'peopleCopied' : 'peopleCopy')}
                  </SettingsButton>
                </SettingsNote>
              )}
            </div>
          </form>
        </SettingsGroup>
      )}
      {error && <SettingsNote tone="danger">{t(error)}</SettingsNote>}
      {!list ? (
        error ? null : <SettingsNote>{t('loading')}</SettingsNote>
      ) : (
        <SettingsGroup>
          {list.people.map((person) => (
            <SettingsRow
              key={person.id}
              data-person={person.id}
              label={
                <>
                  <bdi>{person.name}</bdi>
                  {person.admin && <> <span className="oa-set-tag">{t('peopleAdmin')}</span></>}
                  {person.you && <> <span className="oa-set-tag">{t('peopleYou')}</span></>}
                </>
              }
              hint={person.email ?? undefined}
            >
              {!person.admin && !person.you && person.email ? remove(person.email) : null}
            </SettingsRow>
          ))}
          {list.invites.map((invite) => (
            <SettingsRow key={invite.email} data-invite={invite.email} label={<bdi>{invite.email}</bdi>} hint={t('peoplePending')}>
              {remove(invite.email)}
            </SettingsRow>
          ))}
        </SettingsGroup>
      )}
      <SettingsNote>{t('peopleNote')}</SettingsNote>
      {removing && (
        <Dialog label={t('peopleRemoveTitle', { email: removing })} onClose={close}>
          <h2>{t('peopleRemoveTitle', { email: removing })}</h2>
          <p>{t('peopleRemoveBody')}</p>
          <div className="oa-dialog-actions">
            <button type="button" className="oa-btn" disabled={busy} onClick={close}>
              {t('cancel')}
            </button>
            <button type="button" className="oa-btn" data-danger="true" disabled={busy} onClick={() => void change('remove', removing)}>
              {t('peopleRemove')}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
