# VPS CPU changes · 21 December 2026

The production patch is relative to the exact image in manifest.json. The GitHub source baseline differs from the VPS. Verify each input SHA-256, apply the patch from /app and verify all resulting file hashes before deployment. Run the benchmark in an isolated disposable container with no network and a writable temporary directory. Feed bench.cjs on stdin to node - test old or node - test new. Compare the result digests. Never mount live data for the tests.
