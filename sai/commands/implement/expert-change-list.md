# Expert-change list

Judge each change the expert made to the build, so the expert stage can keep or undo it. Done when every entry of the list has its verdict line.

After the build, the expert owns the code, and the coordinator relays its corrections to you as one expert-change list instead of a step: one entry per change with its identifier and paths, and the diff command of the stage. Read each change against the plan and the stage diff, and answer it: `accept`, or `reject` with the concrete reason, one `<identifier>: accept|reject — <reason>` line per entry in `summary`, however many entries the list holds; the three-sentence limit of `summary` does not apply. The list asks for verdicts only: leave every file as it is, add no change of your own, and return a `completed` report with `changed_files: []`, `test_command: ""` (no test ran), and `notes` naming any change you could not judge.
