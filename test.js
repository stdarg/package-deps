'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const packageDeps = require('./index');
const pkg = require('./package.json');

describe('package-deps findAll', function() {
    it('rejects a non-string argument', function() {
        assert.throws(() => packageDeps.findAll(42), /pathToPackageJson argument is not str/);
    });

    it('rejects an empty string', function() {
        assert.throws(() => packageDeps.findAll(''), /pathToPackageJson is an empty str/);
    });

    for (const input of ['./', './package.json']) {
        it('finds installed dependencies with ' + input, function() {
            const deps = packageDeps.findAll(input);
            assert.equal(deps.packageJson, path.join(__dirname, 'package.json'));
            assert.deepEqual(deps.dependencies, pkg.dependencies);
            for (const name of Object.keys(pkg.dependencies)) {
                assert.equal(deps[name].packageJson,
                    path.join(__dirname, 'node_modules', name, 'package.json'));
            }
            assert.deepEqual(deps.debug.dependencies, require('debug/package.json').dependencies);
            assert.deepEqual(deps.is2.dependencies, require('is2/package.json').dependencies);
        });
    }

    it('returns just the root metadata at depth 0', function() {
        assert.deepEqual(packageDeps.findAll('./package.json', 0), {
            prime: { name: pkg.name, version: pkg.version, repository: pkg.repository.url },
            packageJson: path.join(__dirname, 'package.json')
        });
    });

    it('stops at direct dependencies at depth 1', function() {
        const deps = packageDeps.findAll('./package.json', 1);
        assert.deepEqual(deps.dependencies, pkg.dependencies);
        for (const name of Object.keys(pkg.dependencies)) {
            assert.deepEqual(deps[name], {
                packageJson: path.join(__dirname, 'node_modules', name, 'package.json')
            });
        }
    });

    it('stops at depth 2 or follows the full nested tree without a limit', function() {
        // npm can hoist installed dependencies, so build a known nested tree.
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'package-deps-'));
        const child = path.join(root, 'node_modules', 'child');
        const grandchild = path.join(child, 'node_modules', 'grandchild');
        try {
            fs.mkdirSync(grandchild, { recursive: true });
            fs.writeFileSync(path.join(root, 'package.json'), '{"dependencies":{"child":"1"}}');
            fs.writeFileSync(path.join(child, 'package.json'), '{"dependencies":{"grandchild":"2"}}');
            fs.writeFileSync(path.join(grandchild, 'package.json'), '{"dependencies":{"leaf":"3"}}');

            const limited = packageDeps.findAll(root, 2);
            assert.deepEqual(limited.child.dependencies, { grandchild: '2' });
            assert.deepEqual(limited.child.grandchild, {
                packageJson: path.join(grandchild, 'package.json')
            });
            const full = packageDeps.findAll(root);
            assert.deepEqual(full.child.grandchild.dependencies, { leaf: '3' });
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});
