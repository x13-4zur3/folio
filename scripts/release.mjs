import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, createReadStream, mkdirSync, openSync, readFileSync, readSync, closeSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, join } from 'node:path';

const mode = process.argv[2];
const configPath = 'src-tauri/tauri.conf.json';
function releaseVersion() {
  const tag = process.env.GITHUB_REF_NAME;
  assert.match(tag || '', /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/, 'Use a release tag such as v0.7.1.');
  return tag.slice(1);
}

const version = mode === 'version' || mode === 'verify-release'
  ? releaseVersion() : JSON.parse(readFileSync(configPath, 'utf8')).version;
const prefix = `Folio-Data-Studio_${version}`;
const expected = {
  win32: [
    ['nsis','.exe',`${prefix}_x64-setup.exe`],
    ['msi','.msi',`${prefix}_x64.msi`],
  ],
  linux: [
    ['deb','.deb',`${prefix}_amd64.deb`],
    ['appimage','.AppImage',`${prefix}_amd64.AppImage`],
  ],
  darwin: [['dmg','.dmg',`${prefix}_universal.dmg`]],
};

async function writeChecksums(directory, files) {
  const checksumName = 'SHA256SUMS.txt';
  const installers = files.map(item => item[2]).sort();
  const names = readdirSync(directory).filter(name => name !== checksumName).sort();
  assert.deepEqual(names, installers, 'The artifact must contain all expected installers.');
  const lines = [];
  for (const name of installers) {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(join(directory, name))) hash.update(chunk);
    lines.push(`${hash.digest('hex')}  ${name}`);
  }
  writeFileSync(join(directory, checksumName), lines.join('\n') + '\n');
}

if (mode === 'version') {
  const config = JSON.parse(readFileSync(configPath,'utf8'));
  config.version = version;
  writeFileSync(configPath,JSON.stringify(config,null,2)+'\n');
} else if (mode === 'verify') {
  const bundle = process.argv[3];
  const out = process.argv[4];
  assert.ok(bundle && out,'Pass a bundle directory and an output directory.');
  mkdirSync(out,{recursive:true});
  for (const [folder,extension,name] of expected[process.platform] || []) {
    const files = readdirSync(join(bundle,folder)).filter(file => file.endsWith(extension));
    assert.equal(files.length,1,`Expected one ${extension} installer, found ${files.join(', ')}`);
    const source = join(bundle,folder,files[0]);
    assert.ok(basename(source).includes(version),`Incorrect installer version in ${source}`);
    assert.ok(statSync(source).size > 1024,`Empty or truncated installer ${source}`);
    const header = Buffer.alloc(12);
    const handle = openSync(source,'r');
    try { assert.equal(readSync(handle,header,0,12,0),12); }
    finally { closeSync(handle); }
    if (extension === '.exe') assert.equal(header.toString('ascii',0,2),'MZ','Invalid NSIS executable');
    if (extension === '.msi') assert.equal(header.toString('hex',0,8),'d0cf11e0a1b11ae1','Invalid MSI compound file');
    if (extension === '.deb') {
      assert.equal(header.toString('ascii',0,8),'!<arch>\n','Invalid Debian archive');
      assert.equal(execFileSync('dpkg-deb',['-f',source,'Architecture'],{encoding:'utf8'}).trim(),'amd64');
      assert.match(execFileSync('dpkg-deb',['-c',source],{encoding:'utf8'}),/usr\/share\/mime\/packages\/folio-workspace\.xml/);
    }
    if (extension === '.AppImage') assert.ok(header.subarray(0,4).equals(Buffer.from([0x7f,0x45,0x4c,0x46])) && header.subarray(8,11).equals(Buffer.from([0x41,0x49,0x02])),'Invalid Type 2 AppImage');
    if (extension === '.dmg') execFileSync('hdiutil',['verify',source],{stdio:'inherit'});
    copyFileSync(source,join(out,name));
  }
} else if (mode === 'checksums' || mode === 'verify-release') {
  const directory = process.argv[3];
  assert.ok(directory, 'Pass the verified installers directory.');
  const files = mode === 'verify-release' ? Object.values(expected).flat() : expected[process.platform];
  await writeChecksums(directory, files);
} else {
  throw new Error('Use the version, verify, checksums, or verify-release subcommand.');
}
