@echo off
set PATH=<the arming session's PATH>
set WAIT_FOR=feb-second-pass
set GIVE_UP=2026-12-01T18:00:00Z
set HARD_STOP_MIN=120
cd /d "E:\Coding\the-finals-outfit\.claude\worktrees\jovial-fermat-65dc6d\scripts\generated\heavy-outfit-slot"
"C:\Program Files\nodejs\node.exe" run-heavy-slot.mjs >> logs\stdout.log 2>&1
