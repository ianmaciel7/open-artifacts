import { realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const ENV_PREFIX = 'OPEN_HANDOFF_';

/** The Open Handoff home when none is named. */
export const DEFAULT_HOME = '~/.agents/open-handoff';

/** The person's Open Handoff folder (`homeWorkspace`) when nothing is saved. */
export const DEFAULT_HOME_WORKSPACE = '~/OpenHandoff';
export function envValue(env: NodeJS.ProcessEnv | undefined, name: string) { return env?.[name]; }
export function homeFromEnv(env: NodeJS.ProcessEnv = process.env) { return env.OPEN_HANDOFF_HOME || undefined; }

export function expandUserHome(path: string, userHome: string = homedir()): string {
  if (path === '~') return userHome;
  if (path.startsWith('~/') || (process.platform === 'win32' && path.startsWith('~\\'))) return join(userHome, path.slice(2));
  return path;
}

export type HomeChoice = "new" | "explicit";

/** What {@link resolveHomeDetail} found. */
export interface HomeResolution {
  /** The home folder, absolute. */
  path: string;
  choice: HomeChoice;
  /** The default home and the old one, absolute. */
  defaultPath: string;
  /** One line for the daemon's log and for `open-handoff doctor` when the old home is involved. */
  note?: string;
}

/** Options of {@link resolveHome}. */
export interface ResolveHomeOptions {
  /** The home asked for (a `--home` argument, a host's option). Left out: `OPEN_HANDOFF_HOME` of `env` (or its old name). */
  home?: string;
  env?: NodeJS.ProcessEnv;
  /** The person's home folder (`~`). Default `os.homedir()`. */
  userHome?: string;
  /** `false`: look again instead of using what this process found before (tests). */
  cache?: boolean;
}

export function resolveHomeDetail(options: ResolveHomeOptions = {}): HomeResolution {
  const user = options.userHome ?? homedir();
  const defaultPath = resolve(expandUserHome(DEFAULT_HOME, user));
  const named = options.home || homeFromEnv(options.env);
  const path = named ? resolve(expandUserHome(named, user)) : defaultPath;
  return { path, choice: path === defaultPath ? 'new' : 'explicit', defaultPath };
}
export function resolveHome(options: ResolveHomeOptions = {}) { return resolveHomeDetail(options).path; }
export function defaultHomeWorkspace(userHome: string = homedir()) { return DEFAULT_HOME_WORKSPACE; }

export function isSharedHome(home: string, userHome: string = homedir()): boolean {
  // The path as the disk has it: where letter case does not count, another spelling is the same folder.
  const real = (path: string): string => {
    try {
      return realpathSync.native(path);
    } catch {
      return resolve(path);
    }
  };
  const at = real(expandUserHome(home, userHome));
  return [DEFAULT_HOME].some((shared) => real(expandUserHome(shared, userHome)) === at);
}
