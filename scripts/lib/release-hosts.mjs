// Which asset hosts the live release and the one before it (the rollback) rely on: scripts/release-hosts.json.
//
// A release leaves unchanged files on earlier releases' immutable hosts, so deleting an old deployment can break the live
// site, or the way back from it. The list names every host of both releases. Three things read it: the in-use check to run
// before removing a deployment (scripts/release-hosts.mjs), the hourly health check, and the test that holds the live half
// to deploy.yml and the routes file. Each host carries the files to ask it for: its manifest, where it has one, and one
// file the app uses. "plans" records the kept copies of each release's plan and hosts file (kept-plans.mjs).
import { shardHosts, digest } from './asset-shards.mjs';
import { checkPlanRecords } from './kept-plans.mjs';
import { joinBase } from '../../src/lib/asset-routing.mjs';

export const HOSTS_FILE = 'scripts/release-hosts.json';
export const ROLES = { live: 'live release', rollback: 'rollback release' };

export function parseReleaseHosts(text) {
  const list = JSON.parse(text);
  if (list?.formatVersion !== 1) throw new Error(`Invalid ${HOSTS_FILE}`);
  for (const key of Object.keys(ROLES)) {
    const { release, hosts } = list[key] ?? {};
    if (!release || !Array.isArray(hosts) || !hosts.length) throw new Error(`${HOSTS_FILE} names no ${ROLES[key]}`);
    for (const { url, role, files } of hosts)
      if (!/^https:\/\/[a-z0-9.-]+\/$/.test(url ?? '') || !role || !files?.length) throw new Error(`Invalid host in ${HOSTS_FILE}: ${url}`);
    if (new Set(hosts.map(host => host.url)).size !== hosts.length) throw new Error(`${HOSTS_FILE} repeats a host of ${release}`);
  }
  checkPlanRecords(list.plans, HOSTS_FILE);
  if (list.live.release === list.rollback.release) throw new Error('The live and the rollback release are the same');
  return list;
}

/** What is wrong between the list's live half and the hosts deploy.yml and the routes file name (readDeployConfig). */
export function listProblems(list, config) {
  const listed = new Set(list.live.hosts.map(host => host.url)), used = new Set(config.assetHosts.map(host => host.base));
  return [...[...used].filter(url => !listed.has(url)).map(url => `${url} is used by the site but not listed`),
    ...[...listed].filter(url => !used.has(url)).map(url => `${url} is listed as live but the site does not use it`)];
}

/** Every listed host once, with the releases that rely on it. */
export function listedHosts(list) {
  const byUrl = new Map();
  for (const [key, title] of Object.entries(ROLES)) for (const host of list[key].hosts) {
    const entry = byUrl.get(host.url) ?? { url: host.url, files: new Set(), usedBy: [] };
    host.files.forEach(file => entry.files.add(file));
    entry.usedBy.push(`the ${title} ${list[key].release} (${host.role})`);
    byUrl.set(host.url, entry);
  }
  return [...byUrl.values()].map(entry => ({ ...entry, files: [...entry.files] }));
}

/** The releases that rely on a host, given as a URL, a host name or its first label ("8dfa5134"). */
export function hostUsers(list, host) {
  const name = String(host).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)*$/.test(name)) throw new Error(`Not a host: ${host}`);
  return listedHosts(list).filter(({ url }) => { const known = new URL(url).hostname; return known === name || known.split('.')[0] === name; })
    .flatMap(entry => entry.usedBy);
}

/** The list once `release` is live on the hosts in `config`: the release that was live becomes the rollback. A host both
 *  use keeps its files to ask for; a new one takes them from `probes` (url -> files). `kept` is keepPlan's answer. The
 *  records of earlier plans stay, and so does anything else in the file. */
export function nextReleaseHosts(list, release, config, probes = new Map(), kept) {
  const known = new Map(listedHosts(list).map(host => [host.url, host.files]));
  const hosts = config.assetHosts.map(({ name, base }) => {
    const files = probes.get(base) ?? known.get(base);
    if (!files) throw new Error(`Say which files to ask ${base} (${name}) for: --probe ${base} manifest.json,<a file the app uses>`);
    return { url: base, role: name, files };
  });
  const next = { ...list, live: { release, hosts }, rollback: list.live.release === release ? list.rollback : list.live };
  if (kept) next.plans = { ...list.plans, [kept.release]: kept.record };
  return parseReleaseHosts(JSON.stringify(next));
}

/** One file to ask each of a plan's hosts for: the first it owns, since those are what the app requests there. */
export function planProbes(plan, hostsFile) {
  if (hostsFile.planSha256 !== digest(JSON.stringify(plan))) throw new Error('The hosts file is not about this plan');
  const hosts = shardHosts(plan, hostsFile, { requireAll: true }), first = new Map();
  for (const [p, id] of Object.entries(plan.owners).sort(([a], [b]) => (a < b ? -1 : 1))) if (!first.has(id)) first.set(id, p);
  return new Map([...first].map(([id, p]) => [joinBase(hosts[id], ''), ['manifest.json', p]]));
}
