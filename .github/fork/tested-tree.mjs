// This fork only. Says whether Linux and Windows already ran and passed on exactly the tree of this main commit, so
// that Check and Check (Windows) need not test it again. Each gate job leaves an artifact named after the tree it
// tested, only after its tests passed. Every doubt answers "no", and then everything runs.
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const markers = [
  { name: 'tested-linux', path: '.github/workflows/ci.yml' },
  { name: 'tested-windows', path: '.github/workflows/ci-windows.yml' },
];

export async function alreadyTested({ sha }, api) {
  const { tree } = await api(`git/commits/${sha}`);
  if (!tree?.sha) return false;
  for (const { name, path } of markers) {
    if (!(await passed(`${name}-${tree.sha}`, path, api))) return false;
  }
  return true;
}

/** An artifact alone proves little: its run must be a successful pull request run of that workflow, not from a fork. */
async function passed(name, path, api) {
  const { artifacts } = await api(`actions/artifacts?name=${name}&per_page=20`);
  for (const artifact of artifacts) {
    const from = artifact.workflow_run;
    if (artifact.name !== name || artifact.expired || !from || from.head_repository_id !== from.repository_id) continue;
    const run = await api(`actions/runs/${from.id}`);
    if (run.path === path && run.event === 'pull_request' && run.conclusion === 'success') return true;
  }
  return false;
}

async function main() {
  const { GITHUB_API_URL = 'https://api.github.com', GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_TOKEN } = process.env;
  const api = async path => {
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, {
      headers: { Authorization: `Bearer ${GITHUB_TOKEN}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`${response.status} for ${path}`);
    return response.json();
  };
  let skip = false;
  try {
    skip = await alreadyTested({ sha: GITHUB_SHA }, api);
  } catch (error) {
    console.log(`::warning::Could not look up earlier test runs, testing everything: ${error.message}`);
  }
  console.log(skip ? 'Linux and Windows already passed on this tree: not testing it again.' : 'Testing this tree.');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `skip=${skip}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
