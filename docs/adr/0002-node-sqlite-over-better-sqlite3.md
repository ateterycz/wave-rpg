# node:sqlite instead of better-sqlite3

better-sqlite3 was the planned database library, but it ships no prebuilt binary for Node 24 and this development machine has no C++ toolchain (VS2022 without the VC++ workload), so `npm install` fails at node-gyp. Node's built-in `node:sqlite` (`DatabaseSync`) offers a near-identical synchronous API with zero dependencies, so the server uses it instead. Don't "upgrade" back to better-sqlite3 without confirming prebuilds exist for the current Node major — the same install failure will return.
