# Private recovery copies only

These unchanged ca65/ld65 WASM files and their original manifest were preserved
from checkpoint 172575a before the pinned WASI SDK 31 replacement was tested.
They are not served by the application. Their exact original WASI libc remains
unknown. Preserve in the private backup, but exclude this recovery directory
from any future authorized public snapshot; it does not inherit the new build's
provenance. Historical evidence remains in vendor/cc65/WASI-PROVENANCE-REVIEW.md.
