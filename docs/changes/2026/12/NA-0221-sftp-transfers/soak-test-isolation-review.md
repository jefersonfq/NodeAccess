# Independent review — isolate soak diagnostic contract fixture
Decision: GO_TEST_ISOLATION_FIX. Only tools/network-access/soak-diagnostics.test.mjs changes, baseline c96644f3f2cc710b970379487bfd61d02b18c77e. No blocking finding.

The author's same-source/same-command comparison demonstrates failure with ERR_MODULE_NOT_FOUND when backend dist is absent and success when only the resolvable runtime module exists. This establishes the local hidden prerequisite and is consistent with the remote test location; the remote inner exception was not published, so local and remote evidence remain distinguished.

The correction supplies a private temporary fixture, copies the actual current soak/diagnostic sources and verifies byte equality, and provides only a resolvable runtime placeholder. The placeholder throws if mock.module fails to replace it. The original assertions, mock behavior, failure marker, active timing check and runtime cleanup remain unchanged. This tests the diagnostic contract without depending on a concurrent backend build. No product code, timeout, concurrency, build ordering or gate policy changed.

Independent reproduction in an outer fixture with no backend dist and NODE_V8_COVERAGE enabled passed5/5,exit0. Both generated inner fixture and outer fixture were removed. V8 artifacts were inspected and record actual copied soak/diagnostic paths. node-map.mjs filters exact inventory paths, so copies are not reattributed to original sources or used to inflate their coverage. Author separately reported5/5 with V8 off and on in clean fixtures.

Final test hash7cb288a4ee7e71b6189a377facf6858e498a14007f1233a1e04bd06d9e14bf51 matches delivery. All201 reviewed-source hashes remain valid; diffcheckPASS. Author lintPASS was reviewed but not duplicated. No scanner, CI polling, Docker or full gate was performed by this reviewer. The authorized single security scan may proceed; final committed gates remain required.

Exact reproduction and hashes are in soak-test-isolation-review.json and soak-test-isolation-independent.json.
