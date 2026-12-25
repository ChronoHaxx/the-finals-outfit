// The plan and hosts file of every release whose hosts we keep. Without them those hosts can't be reused or checked, and
// they are too big for a public repository's history (33 MB each), so two copies stay on this PC, one per disk, and
// scripts/release-hosts.json records each file's name, size and sha256. Every copy is hashed before it is used. Nothing
// here deletes or overwrites one. With no good copy left, the way out is a full release, which needs no earlier plan.
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, delimiter, dirname, join } from 'node:path';
import { digest, validateShardPlan } from './asset-shards.mjs';

const FOLDERS = ['C:/work/the-finals-outfit/release-plans', 'E:/Coding/the-finals-outfit/scripts/generated/release-plans'];
/** RELEASE_PLANS replaces the two folders, and must be set wherever RELEASE_ROOT is (tests): a test never writes to the real ones. */
export function planFolders(env = process.env) {
  if (env.RELEASE_PLANS) return env.RELEASE_PLANS.split(delimiter);
  if (env.RELEASE_ROOT) throw new Error('RELEASE_ROOT is set, so set RELEASE_PLANS too');
  return FOLDERS;
}

const KINDS = ['plan', 'hosts'];
// Git may check the small hosts file out with CRLF line ends; the record is of the file as written, with LF.
const same = (bytes, { sha256 }) => digest(bytes) === sha256 || (bytes.length < 1e6 && digest(bytes.toString('utf8').replaceAll('\r\n', '\n')) === sha256);

export function checkPlanRecords(plans, where) {
  for (const [release, record] of Object.entries(plans ?? {})) for (const kind of KINDS) {
    const { file, sha256, bytes } = record?.[kind] ?? {};
    if (!/^[\w.-]+$/.test(release) || !/^[\w-][\w.-]*\.json$/.test(file ?? '') || !/^[0-9a-f]{64}$/.test(sha256 ?? '') || !(Number.isInteger(bytes) && bytes > 0))
      throw new Error(`Invalid ${kind} record of ${release} in ${where}`);
  }
}

/** Copies a release's plan and hosts file into every folder, reads each copy back, and returns what to record. */
export function keepPlan(planFile, hostsFile, folders = planFolders()) {
  const files = { plan: planFile, hosts: hostsFile }, bytes = { plan: readFileSync(planFile), hosts: readFileSync(hostsFile) };
  const plan = JSON.parse(bytes.plan); validateShardPlan(plan);
  if (JSON.parse(bytes.hosts).planSha256 !== digest(JSON.stringify(plan))) throw new Error('The hosts file is not about this plan');
  const record = Object.fromEntries(KINDS.map(kind => [kind, { file: basename(files[kind]), sha256: digest(bytes[kind]), bytes: bytes[kind].length }]));
  checkPlanRecords({ [plan.version]: record }, 'this release');
  for (const folder of folders) for (const kind of KINDS) {
    const at = join(folder, plan.version, record[kind].file);
    if (!existsSync(at)) {
      mkdirSync(dirname(at), { recursive: true });
      copyFileSync(files[kind], `${at}.part`); renameSync(`${at}.part`, at); // never half a file under the real name
    }
    if (digest(readFileSync(at)) !== record[kind].sha256) throw new Error(`A different file is already kept as ${at}. Nothing was overwritten`);
  }
  return { release: plan.version, record };
}

/** Makes sure `targets` ({ plan, hosts }) hold a release's recorded files: checks the ones that exist, copies the others. */
export function fetchPlan(list, release, targets, folders = planFolders()) {
  const record = list.plans?.[release];
  if (!record) throw new Error(`No plan is recorded for ${release}`);
  const done = {};
  for (const kind of KINDS) {
    const { file } = record[kind], target = targets[kind];
    if (existsSync(target)) {
      if (!same(readFileSync(target), record[kind])) throw new Error(`${target} is not the recorded ${file} of ${release}. Move it away and run again`);
      done[kind] = 'already there'; continue;
    }
    const tried = [];
    for (const folder of folders) {
      const at = join(folder, release, file);
      if (!existsSync(at)) { tried.push(`${at} is missing`); continue; }
      const bytes = readFileSync(at);
      if (!same(bytes, record[kind])) { tried.push(`${at} is damaged`); continue; }
      mkdirSync(dirname(target), { recursive: true });
      try { writeFileSync(`${target}.part`, bytes); renameSync(`${target}.part`, target); } finally { rmSync(`${target}.part`, { force: true }); }
      done[kind] = `copied from ${at}${tried.length ? ` (${tried.join('; ')}: copy it there again)` : ''}`; break;
    }
    if (!done[kind]) throw new Error(`No good copy of ${file} of ${release} is left (${tried.join('; ')}). Its hosts can't be reused without it: make a full release (UNCHANGED=upload)`);
  }
  return done;
}
