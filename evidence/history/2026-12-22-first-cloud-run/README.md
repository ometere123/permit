# First Cloud run, 22 December 2026 (superseded)

Kept unaltered. Captured from deployed revision `efab56a`. The current
evidence is in [../../cloud](../../cloud).

Two things in this set prove less than their names suggest:

* **`cases/02-native-retry` ends CANCELED.** The stamp press failed and the
  retry succeeded, but the test then withdrew the application. It shows the
  retry, not a completed case.
* **`cases/07-competing-requests-*` never contended for the lever.** The second
  lever run was queued after the first had finished, so these show a single
  effect but not the concurrency key holding a run back. The test had
  countersigned the two cases about three seconds apart.

The public exhibits these describe are no longer listed on the site.
