// The one comment on a pull request that says where its preview is (.github/fork/PREVIEW.md).
//   node preview-comment.mjs <pr> <building|ready|full|failed|removed>
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const MARKER = '<!-- oh-preview -->';

export function commentBody(state, url, run) {
  const lines = {
    building: `building. It will be at ${url}`,
    ready: `ready at ${url}\n\nSign in with the preview owner key. It is removed when this pull request closes.`,
    full: 'none, as the limit of open previews is reached (variable `PREVIEW_MAX`).',
    failed: 'the build or the publishing failed.',
    removed: 'removed, as this pull request is closed.',
  };
  if (!lines[state]) throw new Error(`Unknown state: ${state}`);
  return `${MARKER}\n**Preview:** ${lines[state]}${run ? `\n\n[Workflow run](${run})` : ''}`;
}

/** Edits the pull request's preview comment, or writes it. */
export function setPreviewComment(pr, state) {
  const { GITHUB_REPOSITORY: repo, GITHUB_REPOSITORY_OWNER: owner, OA_WRANGLER_OVERRIDES, GITHUB_SERVER_URL, GITHUB_RUN_ID } = process.env;
  const origin = JSON.parse(OA_WRANGLER_OVERRIDES || '{}').vars?.OA_APP_ORIGIN ?? '';
  const subdomain = /^https:\/\/[^.]+\.([a-z0-9-]+)\.workers\.dev$/.exec(origin)?.[1];
  const url = `https://oh-preview-${pr}.${subdomain}.workers.dev`;
  const body = commentBody(state, url, `${GITHUB_SERVER_URL}/${repo}/actions/runs/${GITHUB_RUN_ID}`);
  const gh = (args) => execFileSync('gh', ['api', ...args], { encoding: 'utf8' });
  // Only a comment of the workflow or of the owner is edited: anyone can write the marker in theirs.
  const mine = `.[] | select((.user.login == "github-actions[bot]" or .user.login == "${owner}") and (.body | startswith("${MARKER}"))) | .id`;
  const id = gh([`repos/${repo}/issues/${pr}/comments?per_page=100`, '--paginate', '--jq', mine]).trim().split('\n')[0];
  if (id) gh(['-X', 'PATCH', `repos/${repo}/issues/comments/${id}`, '-f', `body=${body}`]);
  else if (state !== 'removed') gh([`repos/${repo}/issues/${pr}/comments`, '-f', `body=${body}`]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) setPreviewComment(process.argv[2], process.argv[3]);
