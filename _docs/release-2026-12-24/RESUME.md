# Resume here (24 Dec 2026, paused at the PC steward's request until after 12:50)

**Head:** a29a712 on `claude/release-v22-2026-12-24`, pushed, PR 160 (draft). This note is a local commit on top.

**Done**
- All of #154 to #159 merged in, patch notes, runbook, hands-on check, review server.
- The coordinator's requests of 24 Dec: both copy modes, the in-place-edit hard stop, resume and speed limit for the
  download, hands-on step 3 on the Quarter-Zip Shirt, Android AR only at `?arview=1`.
- Full suite at a29a712: 1,296 tests, 1,282 pass, 6 skipped, 8 fail. The 8 are the known ones that need `public/models`
  fixtures (ski blade, five socketed statics, base body geometry and UV).
- The checks read only v21's three manifests (18.6 MB) and the two plans from E:, never its staged folders.

**First after the pause: frozen hosts** (the coordinator's two messages, read 10:26Z; not started). They replace the 17 GB
download: v21's three hosts keep serving the unchanged files, and v22 uploads a new control plus a leaf for the new files.
The download mode is already committed in a29a712 (`tools/fill-from-hosts.mjs`, `COPY_FROM=hosts`): **take it out**. Keep
`COPY_FROM=disk` as the fallback, and `check-in-place.py` as a hard stop.

*Step 1: planner and verifier, own commits, with tests* (`asset-shards.mjs`, `verify-shards.mjs`, `stage-asset-shard.mjs`)
1. A frozen host is checked against its own pinned manifest and its own old plan, never the new plan's hash. Every file v22
   routes to it has the same source hash and size in v22's plan.
2. It never owns a control index. v21's old indexes on 8dfa5134 are unreachable from v22; everything under
   `reconstructed-assemblies-v1/` comes from the new control.
3. One owner per file. The loaded body, skins and attachments resolve to the same host.
4. Dependencies close inside each host.
5. With no frozen hosts, plans are byte-identical to today's; prove it on a fixture.
6. Tests that fail for the right reason: a changed file on a frozen host, a missing one, a wrong old manifest, a control
   routed to a frozen host, a file with two owners.
7. Before any upload, run the real verifier read-only against v21's live hosts (manifests plus its normal small sample).

*Step 2: name and protect the hosts*
- One committed file lists every host the live and the rollback release rely on (icons, models, animations, scenes, Chinals
  too). The staging tool writes it. A test fails if it disagrees with deploy.yml and reconstruction-routes.json.
- A small "is this host in use?" check that exits with an error and names the release. No delete tool. The runbook: run it
  before removing any deployment by hand; any clean-up script must call it.
- The hourly health check covers every host in the list, rollback included: the manifest and one file each.
- Confirm the health check, the share cards and the gated Worker's staging accept the longer list. The runbook says which
  hosts must stay, and when to do a full release again.

*Step 3: check the reused files before going live* (`run-upload.sh`, after the upload, before the bump)
- A header-only request for every file taken from a frozen host, plus hashes of at least 200 random ones spread over hosts
  and file types. Any miss: no "done" line. Resumable, few at a time, a retry before calling a file missing.
- Tell the coordinator the request count and minutes; it must not run while the user plays online.

*Step 4: rollback test on this PC*, small made-up release served locally: v1 full, v2 with frozen hosts on v1, back to v1.
- v1 resolves every file after v2; going back needs only the bump reverted; the in-use check protects v1's hosts in both states.
- Remove a frozen host: the pre-live check and the health check both catch it.

Send the commits in reviewable steps, then the new numbers: files and MB read from E: (with the 3,505 the control needs),
seconds, upload size. Nothing heavy, no staging, no upload.

**Then**
1. Send the coordinator (Finals main chat) the test result and a summary of the points above. Not sent yet.
2. Look at PR 160's CI on a29a712.
3. Wait for session 602's chest-pin fix. Merge it here, then follow "The blocker" in `README.md`.
4. One browser check on that build, when the steward gives the graphics card (place kept in the queue).

**Not run**
- The browser check of the merged build, and Android AR on a real phone.
- The full 1,864-folder in-place listing, the real copy or download, the plan, the real gate, staging. The download needs
  the user's own yes, staging needs their time, and the upload and merge need their typed go.
