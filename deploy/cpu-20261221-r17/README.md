# Zalo delivery receipts

Apply production.patch to the R16 image and verify input and output file digests in manifest.json. No data, configuration, sessions or credentials belong in the build. Webhook requests stay independent. Only last-delivery metadata for the same store and event-loop turn shares a file write. Test using node - test old and node - test new with bench.cjs on stdin in isolated disposable containers. Run the account isolation suite on both images.
