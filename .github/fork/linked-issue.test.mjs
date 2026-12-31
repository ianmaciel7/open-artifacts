import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkPullRequest, closedIssues } from './linked-issue.mjs'

const repo = 'owner/name'
const pr = (over = {}) => ({ number: 10, body: 'Closes #4', user: { login: 'someone' }, labels: [], ...over })
const github =
  ({ issues = { 4: { state: 'open' } }, pulls = [] } = {}) =>
  async (path) =>
    path.includes('/pulls?') ? pulls : (issues[path.split('/').pop()] ?? null)

test('reads closing keywords, not comments, code or other repositories', () => {
  assert.deepEqual(closedIssues('Fixes: #1, resolves owner/name#2\nclosed https://github.com/owner/name/issues/3', repo), [1, 2, 3])
  assert.deepEqual(closedIssues('<!-- Closes #1 -->\n`Closes #2`\n```\nfixes #3\n```\nfixes other/repo#4, see #5', repo), [])
  assert.deepEqual(closedIssues(null, repo), [])
})

test('blocks a pull request with no issue', async () => {
  assert.equal((await checkPullRequest(pr({ body: 'Some change' }), repo, github())).ok, false)
})

test('blocks an issue that is missing, closed or really a pull request', async () => {
  for (const issues of [{}, { 4: { state: 'closed' } }, { 4: { state: 'open', pull_request: {} } }]) {
    assert.equal((await checkPullRequest(pr(), repo, github({ issues }))).ok, false)
  }
})

test('lets a linked pull request through', async () => {
  assert.equal((await checkPullRequest(pr(), repo, github())).ok, true)
})

test('blocks the second pull request for an issue and names the first branch', async () => {
  const pulls = [{ number: 7, body: 'closes #4', head: { ref: 'first-branch' }, user: { login: 'someone' } }]
  const second = await checkPullRequest(pr(), repo, github({ pulls }))
  assert.equal(second.ok, false)
  assert.match(second.message, /#7 \(branch first-branch\)/)
  const first = await checkPullRequest(pr({ number: 7 }), repo, github({ pulls }))
  assert.equal(first.ok, true)
})

test('exempts Dependabot and the no-issue label', async () => {
  for (const over of [{ user: { login: 'dependabot[bot]' } }, { labels: [{ name: 'no-issue' }] }]) {
    assert.equal((await checkPullRequest(pr({ body: '', ...over }), repo, github())).ok, true)
  }
})
