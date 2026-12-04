# Independent review — terminal keyboard diagnostics
Baseline: 12add2a85638a42bf699a9996625ccd5884f5406.
Decision: GO_WITH_RISKS. Seven proposed files reviewed; no blocking finding. Exact file/patch hashes and independent test result are in terminal-keyboard-patch-review.json.

The same collapse wait timed out at line 658:14 on 100c and 12add. The controlled local reproduction passed the original pair plus twenty Enter/Space pairs. These facts support diagnostic instrumentation before another CI execution; they do not establish an environmental or product cause.

The harness diff adds only the observer wrapper/import and phase markers. Existing visible/focus checks, two real Enter operations, expanded/collapsed waits, assertions and original errors remain intact, with unchanged timeout policy. Initial node capture occurs after the existing visible wait. On action failure the identical error is rethrown. Observation records no text/HTML/raw events/host identifiers; counters saturate at eight. Listener cleanup runs in finally and was exercised in Chromium and native Node EventTarget tests. Diagnostic readout failure does not replace the original action error.

The log marker parser is restricted to terminal-experience-playwright.cjs, bounded by the existing 64 KiB log and a 1 KiB marker line. It exports enums, safe integer counters 0..8 and a boolean only. The CI projection validates again and accepts keyboard only for the terminal harness. Optional fields cannot modify gate status, failure list or exit codes. Unknown arbitrary values and private fields are rejected or replaced by UNKNOWN.

Independent execution of all three temporary test files passed 53/53, zero failures/skips, exit 0, 3349.1 ms, including real Chromium Enter/Space and prevented-second-Enter cases, real repeat saturation, node replacement/focus, error identity, cleanup and malicious parser inputs. Existing checkout hashes matched the manifest; the proposed patch was not applied by this reviewer.

Limitations: prevented is observed during capture only; nodeReplaced compares initial and failure-time references, not every transient replacement. Counters are bounded section totals, and target is the latest relevant keydown target. These limits must remain explicit. This review approves only narrow diagnostic instrumentation and subsequent required validation, not a causal fix or merge.
