// Builds public/resume.pdf from resume/resume.typ (which reads resume/resume.json).
// The public PDF never has a phone number. With --phone, builds a copy for
// handing out directly instead: the number comes from the RESUME_PHONE
// environment variable (e.g. set in mise.local.toml) and the PDF goes to
// resume/private/resume.pdf, which is gitignored and never deployed.
//
// Uses `typst` from PATH when it is the pinned version; otherwise downloads the
// pinned release from GitHub (checked against its sha256) into
// node_modules/.cache/typst. Fonts come from the @expo-google-fonts packages.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { arch, platform } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = '0.15.1';
const ASSETS = {
  'darwin-arm64': [
    'typst-aarch64-apple-darwin',
    '48f62ed034aa3a7978309579ac6ca00045e2ef0da73114e8af27cfd8e74dc05a',
  ],
  'darwin-x64': [
    'typst-x86_64-apple-darwin',
    '7f9fdd9584866245de9a79e0add8f9236fae6f40a8a45e2c4771ccc14db4e0fa',
  ],
  'linux-arm64': [
    'typst-aarch64-unknown-linux-musl',
    '5aa8d74a3d906e60ea12a66ac2f37f8eef1b14cbad7182a745e393a10c23dcee',
  ],
  'linux-x64': [
    'typst-x86_64-unknown-linux-musl',
    'a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c',
  ],
};
const FONTS = ['oswald', 'roboto-condensed', 'source-code-pro'];

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cache = join(root, 'node_modules', '.cache', 'typst', VERSION);

function typstOnPath() {
  try {
    const out = execFileSync('typst', ['--version'], { encoding: 'utf8' });
    return out.split(/\s+/)[1] === VERSION ? 'typst' : null;
  } catch {
    return null;
  }
}

async function downloadTypst() {
  const key = `${platform()}-${arch()}`;
  const asset = ASSETS[key];
  if (!asset)
    throw new Error(
      `No pinned typst ${VERSION} build for ${key}; install typst ${VERSION}.`,
    );
  const [name, sha256] = asset;
  const bin = join(cache, name, 'typst');
  if (existsSync(bin)) return bin;

  const url = `https://github.com/typst/typst/releases/download/v${VERSION}/${name}.tar.xz`;
  console.log(`Downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok)
    throw new Error(`Download failed: ${res.status} ${res.statusText}`);
  const data = Buffer.from(await res.arrayBuffer());
  const actual = createHash('sha256').update(data).digest('hex');
  if (actual !== sha256)
    throw new Error(`Checksum mismatch for ${name}: ${actual}`);

  mkdirSync(cache, { recursive: true });
  const archive = join(cache, `${name}.tar.xz`);
  writeFileSync(archive, data);
  execFileSync('tar', ['-xJf', archive, '-C', cache]);
  return bin;
}

const typst = typstOnPath() ?? (await downloadTypst());
const fontArgs = FONTS.flatMap((f) => [
  '--font-path',
  join(root, 'node_modules', '@expo-google-fonts', f, '400Regular'),
]);

const withPhone = process.argv.includes('--phone');
const phone = process.env.RESUME_PHONE?.trim();
if (withPhone && !phone) {
  throw new Error('Set RESUME_PHONE to build the resume with a phone number.');
}
const output = withPhone
  ? join(root, 'resume', 'private', 'resume.pdf')
  : join(root, 'public', 'resume.pdf');
mkdirSync(dirname(output), { recursive: true });

execFileSync(
  typst,
  [
    'compile',
    '--ignore-system-fonts',
    ...fontArgs,
    ...(withPhone ? ['--input', `phone=${phone}`] : []),
    join(root, 'resume', 'resume.typ'),
    output,
  ],
  { stdio: 'inherit' },
);
console.log(`Built ${output.slice(root.length + 1)}`);
