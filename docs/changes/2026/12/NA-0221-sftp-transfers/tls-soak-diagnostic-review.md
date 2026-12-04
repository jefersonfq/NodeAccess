# Independent TLS soak diagnostic review
GO_WITH_RISKS_DIAGNOSTICS_ONLY for six tooling files. No blocking finding. Baseline99c0ba2a8e9a96ff4b1e52043ee81cfd69efc447.

All original assertions, action results, timeout200ms/injection350ms/drain400ms/client3s/probe10s, concurrency and cleanup path remain intact. Proxy instrumentation preserves receiver/arguments/result/rejection for the existing fault proxy. Failure facts are captured before cleanup; reporter failure cannot replace the original action error. Success emits no marker.

Transport is explicit: bounded stderr marker -> LIVE-only TLS report field -> LIVE-only CI resanitization. Schema, enums, booleans, finite bounded numbers and fixed stage/field allowlists prevent free arguments/identities/stack/messages from publication. Parser limits64KiB/4KiB and existing private stderr tail remain enforced. No private path is followed. Gate status, failures and exit codes are unchanged.

Independent focal run:35/35PASS, zero failures/skips, exit0,1431.3ms. Meaningful negatives cover rejection/still-active calls, receiver/result/error identity, snapshot/emission failures, actual runSoak failure with mocked runtime and cleanup, bounded active set, malformed/oversized/private fields and CI resanitization. No Docker/scanner/full gate executed by reviewer. DiffcheckPASS. All201 reviewed-source hashes match. None of the six touched paths appear in gitleaks fixture manifest; six already-stale entries across five unrelated source paths were identified, all byte-identical to baseline HEAD. No fixture renewal was made or is required by this patch; existing security gate remains authoritative.

Limits: cumulative timings cannot correlate a specific EOF with one operation; authorize includes audit. Existing stderr-tail bounds may omit a marker under excessive output. This is diagnostic instrumentation, not a causal fix or approval of any gate. Real TLS with Node/Python coverage and final committed gates remain required.

The Python wrapper escaped-newline vs literal-newline representation generates identical bytes; author plans cosmetic restoration after current lab. It is not a functional defect or reason to interrupt/repeat the lab. Exact reviewed file hashes and dependency findings are in tls-soak-diagnostic-review.json.
