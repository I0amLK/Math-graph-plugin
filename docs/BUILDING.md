# Building the plugin

Use Node.js 24 (22 or later) with npm. There are no packages to install. From the project root:

    npm run build
    npm run verify

The first command rebuilds exactly the three installable files in the project root: main.js, manifest.json and styles.css. The second reports stale assets without rewriting them, then runs the offline tests. To run just the tests, use npm test.

Edit the JavaScript sections under src/, not the generated main.js. They share one CommonJS scope. scripts/build.cjs defines their order, checks their syntax and assembles them without downloading or rewriting code. Obsidian supplies its own API and CodeMirror modules. Edit CSS and manifest fields under src/; the version lives in package.json. The generated files are checked in so a reviewer can compare them directly. A fresh checkout must pass npm run verify before rebuilding.

The tests exercise the generated plugin with a synthetic vault and simulated host callbacks. They do not certify the oldest supported Obsidian build, a physical phone, or the live editor's rendering and keyboard behavior. Verify those separately, including the declared minimum app version, a recent desktop build and Android. Use disposable v1 notes. Do not overwrite or migrate existing notes for a smoke test.

The workflow verifies branches and pull requests with read-only access. It does not publish, sign releases, or process tags. The package is private to prevent accidental publication to the npm registry.
