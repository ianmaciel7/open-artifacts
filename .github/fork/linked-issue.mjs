// This fork only. The "Linked issue" check: a pull request names the open issue it closes, and no older open pull
// request already closes the same one. So an agent finds the branch of an issue instead of starting a second one.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const EXEMPT_LABEL = 'no-issue'
const EXEMPT_AUTHOR = 'dependabot[bot]'

/** Numbers of this repository's issues that a description closes, read as GitHub reads its closing keywords. */
export function closedIssues(body, repo) {
  // A keyword inside a comment (the template's) or inside code links nothing.
  const text = String(body ?? '').replace(/<!--[\s\S]*?-->|```[\s\S]*?```|`[^`\n]*`/g, ' ')
  const slug = repo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const ref = new RegExp(
    `\\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\\s+(?:#|${slug}#|https://github\\.com/${slug}/issues/)(\\d+)\\b`,
    'gi',
  )
  return [...new Set([...text.matchAll(ref)].map((match) => Number(match[1])))]
}

const exempt = (pr) =>
  pr.user?.login === EXEMPT_AUTHOR || (pr.labels ?? []).some((label) => label.name === EXEMPT_LABEL)

/** `get(path)` returns the parsed GitHub REST answer, or null for a 404. */
export async function checkPullRequest(pr, repo, get) {
  if (exempt(pr)) return { ok: true, message: 'Exempt: Dependabot or the "no-issue" label.' }

  const numbers = closedIssues(pr.body, repo)
  const issues = []
  for (const number of numbers) {
    const issue = await get(`/repos/${repo}/issues/${number}`)
    if (issue && !issue.pull_request && issue.state === 'open') issues.push(number)
  }
  if (issues.length === 0) {
    return {
      ok: false,
      message:
        'No open issue is linked. Add "Closes #<issue number>" to the description, ' +
        `or the "${EXEMPT_LABEL}" label when there is no issue (an upstream sync, for example).`,
    }
  }

  const open = await get(`/repos/${repo}/pulls?state=open&per_page=100`)
  for (const other of open ?? []) {
    if (other.number >= pr.number || other.user?.login === EXEMPT_AUTHOR) continue
    const shared = closedIssues(other.body, repo).find((number) => issues.includes(number))
    if (shared) {
      return {
        ok: false,
        message:
          `Issue #${shared} is already being worked on in #${other.number} (branch ${other.head.ref}). ` +
          'Continue there and close this one.',
      }
    }
  }
  return { ok: true, message: `Linked to ${issues.map((number) => `#${number}`).join(', ')}.` }
}

async function main() {
  const { GITHUB_EVENT_PATH, GITHUB_REPOSITORY, GITHUB_TOKEN, GITHUB_API_URL = 'https://api.github.com' } = process.env
  const get = async (path) => {
    const response = await fetch(GITHUB_API_URL + path, {
      headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
    })
    if (response.status === 404 || response.status === 410) return null
    if (!response.ok) throw new Error(`GitHub answered ${response.status} to ${path}`)
    return response.json()
  }
  // Read the pull request now, not from the event: a re-run must see the description and labels as they are.
  const { number } = JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8')).pull_request
  const pr = await get(`/repos/${GITHUB_REPOSITORY}/pulls/${number}`)
  const { ok, message } = await checkPullRequest(pr, GITHUB_REPOSITORY, get)
  console.log(ok ? message : `::error::${message}`)
  process.exitCode = ok ? 0 : 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
