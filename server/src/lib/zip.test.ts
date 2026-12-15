import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildZip } from './zip';

describe('buildZip', () => {
  const hasUnzip = spawnSync('unzip', ['-v']).status === 0;

  it.skipIf(!hasUnzip)('writes an archive that unzip can read back', () => {
    const files = [
      { name: 'a.txt', data: Buffer.from('hello') },
      { name: 'dir/b.bin', data: Buffer.from([0, 1, 2, 255]) },
    ];
    const zip = buildZip(files);
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);

    const dir = mkdtempSync(path.join(tmpdir(), 'zip-test-'));
    try {
      writeFileSync(path.join(dir, 'out.zip'), zip);
      execFileSync('unzip', ['-q', 'out.zip', '-d', 'x'], { cwd: dir });
      expect(readFileSync(path.join(dir, 'x/a.txt'), 'utf8')).toBe('hello');
      expect([...readFileSync(path.join(dir, 'x/dir/b.bin'))]).toEqual([0, 1, 2, 255]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
