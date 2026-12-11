#!/bin/sh
# DEV-WO1: the PROWESS_MIGRATE_SCRIPT hook the proof scripts already accept (`bash <script> <database name>`).
# Delegates to migrate-test-db.mjs, which refuses anything but a *_test database on a loopback host.
exec node "$(dirname "$0")/../migrate-test-db.mjs" "$@"
