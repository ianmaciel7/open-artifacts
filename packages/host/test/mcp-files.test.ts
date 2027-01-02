import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { artifactUrl, FILE_TYPE } from '@openhandoff/protocol';
import { makeMcpHost, type McpHost } from './mcp-fixture.ts';

describe('site MCP with uploaded library files', () => {
  let host: McpHost;
  let ownerToken: string;
  let viewerToken: string;
  let strangerToken: string;
  let ownerId: string;
  let viewerId: string;

  before(async () => {
    host = await makeMcpHost();
    const ada = await host.person('Ada');
    const bob = await host.person('Bob');
    const eve = await host.person('Eve');
    ownerId = ada.user.id;
    viewerId = bob.user.id;
    ownerToken = (await host.connect(ada.cookie)).access_token;
    viewerToken = (await host.connect(bob.cookie)).access_token;
    strangerToken = (await host.connect(eve.cookie)).access_token;
  });

  after(() => host.close());

  it('lists, reads text content, enforces permissions, and refuses writes on uploaded files', async () => {
    const csv = 'product,qty\npen,5\n';
    const row = await host.catalog.createArtifact({
      type: FILE_TYPE,
      title: 'vendas.csv',
      ownerUser: ownerId,
      file: { name: 'vendas.csv', mime: 'text/csv', size: csv.length, viewer: 'csv' },
    });
    const dir = join(host.dataDir, 'artifacts', row.id);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'content'), csv);

    // Owner sees file in list (including with type: 'file')
    const listed = await host.tool(ownerToken, 'Artifact', { action: 'list', type: FILE_TYPE });
    const items = listed.artifacts as Array<{ url: string; type: string; file?: { name: string } }>;
    assert.equal(items.length, 1);
    assert.equal(items[0]!.url, artifactUrl(row.id));
    assert.equal(items[0]!.file?.name, 'vendas.csv');

    // Owner reads text content
    const read = await host.tool(ownerToken, 'Artifact', { action: 'read', url: artifactUrl(row.id) });
    assert.equal(read.type, FILE_TYPE);
    assert.equal(read.content, csv);

    // Stranger with no access gets not_found
    const noAccess = await host.tool(strangerToken, 'Artifact', { action: 'read', url: artifactUrl(row.id) });
    assert.equal((noAccess.error as { code?: string })?.code, 'not_found');

    // Viewer granted access can read, cannot publish/write
    await host.catalog.upsertGrant({ artifactId: row.id, subjectKind: 'user', subject: viewerId, role: 'viewer', createdBy: ownerId });
    const viewerRead = await host.tool(viewerToken, 'Artifact', { action: 'read', url: artifactUrl(row.id) });
    assert.equal(viewerRead.content, csv);

    // Owner publish/data/comments on uploaded file return unsupported
    const pub = await host.tool(ownerToken, 'Artifact', { action: 'publish', url: artifactUrl(row.id), files: { content: 'hack' } });
    assert.equal((pub.error as { code?: string })?.code, 'unsupported');
    const data = await host.tool(ownerToken, 'ArtifactData', { action: 'list', url: artifactUrl(row.id) });
    assert.equal((data.error as { code?: string })?.code, 'unsupported');
    const comments = await host.tool(ownerToken, 'ArtifactComments', { action: 'read', url: artifactUrl(row.id) });
    assert.equal((comments.error as { code?: string })?.code, 'unsupported');

    // Owner can trash it via Artifact delete
    const del = await host.tool(ownerToken, 'Artifact', { action: 'delete', url: artifactUrl(row.id) });
    assert.equal(del.error, undefined);
  });
});
