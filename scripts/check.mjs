// One command to verify the project. Uses only installed dependencies: never npx,
// so nothing is downloaded, and no AI request, deployment or frontend/dist write happens.
//
//   node scripts/check.mjs                 everything
//   node scripts/check.mjs backend web     selected groups
//
// Groups: backend, web, mobile
import {spawnSync} from 'node:child_process'
import {existsSync, mkdtempSync, readdirSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const windows = process.platform === 'win32'
const python = windows ? '.venv/Scripts/python.exe' : '.venv/bin/python'

function tests(project, ...folders) {
  return folders.flatMap(folder => readdirSync(join(root, project, folder))
    .filter(name => name.endsWith('.test.mjs'))
    .map(name => `${folder}/${name}`))
}

function nodeTests(project, ...folders) {
  return [process.execPath, ['--experimental-strip-types', '--test', '--test-reporter=dot', ...tests(project, ...folders)]]
}

const local = script => [process.execPath, [script]]
const withArgs = ([command, args], ...extra) => [command, [...args, ...extra]]

const groups = {
  backend: () => [
    ['backend tests', 'backend', [join(root, 'backend', python), ['-m', 'pytest', '-q', '-p', 'no:cacheprovider']]],
  ],
  web: () => {
    const output = mkdtempSync(join(tmpdir(), 'speakrecall-web-'))
    process.on('exit', () => rmSync(output, {recursive: true, force: true}))
    return [
      ['web types', 'frontend', withArgs(local('node_modules/typescript/bin/tsc'), '-b')],
      ['web lint', 'frontend', local('node_modules/oxlint/bin/oxlint')],
      ['web and database tests', 'frontend', nodeTests('frontend', 'src', 'tests')],
      ['web build', 'frontend', withArgs(local('node_modules/vite/bin/vite.js'), 'build', '--outDir', output, '--emptyOutDir', '--logLevel', 'warn')],
    ]
  },
  mobile: () => [
    ['mobile types', 'mobile', withArgs(local('node_modules/typescript/bin/tsc'), '--noEmit')],
    ['mobile tests', 'mobile', nodeTests('mobile', 'tests')],
  ],
}

const requested = process.argv.slice(2)
const unknown = requested.filter(name => !groups[name])
if (unknown.length) {
  console.error(`Unknown group: ${unknown.join(', ')}. Use: ${Object.keys(groups).join(', ')}`)
  process.exit(2)
}

const results = []
for (const name of requested.length ? requested : Object.keys(groups)) {
  for (const [label, folder, [command, args]] of groups[name]()) {
    console.log(`\n== ${label}`)
    const cwd = join(root, folder)
    const missing = command === process.execPath && args[0].startsWith('node_modules') && !existsSync(join(cwd, args[0]))
    if (missing || !existsSync(command)) {
      console.error(`Dependencies are not installed in ${folder}/.`)
      results.push([label, false])
      continue
    }
    results.push([label, spawnSync(command, args, {cwd, stdio: 'inherit'}).status === 0])
  }
}

console.log('\n== Summary')
for (const [label, passed] of results) console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`)
process.exitCode = results.every(([, passed]) => passed) ? 0 : 1
