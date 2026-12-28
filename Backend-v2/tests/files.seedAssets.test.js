import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { syncSeedAssets, isSeedAsset, SEED_ROOT } from '../src/core/files/seedAssets.js';

const A = 'a'.repeat(32);
const B = 'b'.repeat(32);

const put = async (file, text) => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, text);
};
const exists = (file) => fs.access(file).then(() => true, () => false);
const tmp = () => fs.mkdtemp(path.join(os.tmpdir(), 'seed-assets-'));

test('syncSeedAssets copies the pictures that are missing and never overwrites one that is there', async () => {
    const seed = await tmp();
    const uploads = await tmp();
    await put(path.join(seed, 'public', 'showcase', `${A}.webp`), 'from-seed-A');
    await put(path.join(seed, 'public', 'showcase', `${B}.webp`), 'from-seed-B');
    await put(path.join(uploads, 'public', 'showcase', `${A}.webp`), 'already-on-server');

    const copied = await syncSeedAssets({ uploadsRoot: uploads, seedRoot: seed });

    assert.equal(copied, 1);
    assert.equal(await fs.readFile(path.join(uploads, 'public', 'showcase', `${A}.webp`), 'utf8'), 'already-on-server');
    assert.equal(await fs.readFile(path.join(uploads, 'public', 'showcase', `${B}.webp`), 'utf8'), 'from-seed-B');
    assert.equal(await syncSeedAssets({ uploadsRoot: uploads, seedRoot: seed }), 0, 'a second run copies nothing');
});

test('syncSeedAssets with no seed folder is a no-op, and a stray file name is not copied', async () => {
    const seed = await tmp();
    const uploads = await tmp();
    assert.equal(await syncSeedAssets({ uploadsRoot: uploads, seedRoot: path.join(seed, 'nope') }), 0);
    await put(path.join(seed, 'public', 'showcase', 'notes.txt'), 'x');
    assert.equal(await syncSeedAssets({ uploadsRoot: uploads, seedRoot: seed }), 0);
    assert.equal(await exists(path.join(uploads, 'public', 'showcase', 'notes.txt')), false);
});

test('a default picture is recognised by its key, an uploaded one is not', async () => {
    const folder = path.join(SEED_ROOT, 'public', 'sv', 'services');
    const [name] = await fs.readdir(folder);
    assert.equal(await isSeedAsset(`public/sv/services/${name}`), true);
    assert.equal(await isSeedAsset(`public/sv/services/${A}.webp`), false);
});
