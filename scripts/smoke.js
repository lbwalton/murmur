#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-only
// Boots the built app headlessly in smoke mode, relays its SMOKE_RESULT
// line, and exits with the app's exit code. Needs no mic, network, or key.
const { spawn } = require('node:child_process')
const { existsSync } = require('node:fs')
const { join } = require('node:path')

const root = join(__dirname, '..')
// Required by node: importing the electron package from plain Node returns
// the path to the Electron binary.
const electronPath = require('electron')

const artifacts = [
  'out/main/index.js',
  'out/preload/settings.js',
  'out/preload/overlay.js',
  'out/preload/audio.js',
  'out/preload/fix.js',
  'out/renderer/settings/index.html',
  'out/renderer/overlay/index.html',
  'out/renderer/audio/index.html',
  'out/renderer/fix/index.html',
  'out/renderer/worklet.js'
]
const missing = artifacts.filter((rel) => !existsSync(join(root, rel)))
if (missing.length > 0) {
  console.log(`SMOKE_RESULT ${JSON.stringify({ ok: false, checks: { buildArtifacts: false } })}`)
  console.error('missing artifacts:', missing)
  process.exit(1)
}

const child = spawn(electronPath, ['.'], {
  cwd: root,
  env: { ...process.env, MURMUR_SMOKE: '1' },
  stdio: ['ignore', 'pipe', 'pipe']
})

let output = ''
child.stdout.on('data', (d) => {
  output += d.toString()
})
child.stderr.on('data', (d) => {
  output += d.toString()
})

// Comfortably above the sum of every check's own worst case (see
// CHECK_TIMEOUT_MS in src/main/smoke.ts): a loaded or GPU-less CI
// runner can legitimately need several of the ink checks' full
// budgets back to back. A hang still ends the run; it just gets a
// fair amount of real time first instead of being judged by a local
// machine's speed.
const KILL_AFTER_MS = 150_000
const killTimer = setTimeout(() => {
  console.error(`smoke timed out after ${KILL_AFTER_MS / 1000}s`)
  child.kill('SIGKILL')
}, KILL_AFTER_MS)

child.on('close', (code) => {
  clearTimeout(killTimer)
  const line = output.split('\n').find((l) => l.startsWith('SMOKE_RESULT '))
  if (!line) {
    console.log(`SMOKE_RESULT ${JSON.stringify({ ok: false, checks: { appBooted: false } })}`)
    console.error('app never printed SMOKE_RESULT. output follows:')
    console.error(output.slice(-2000))
    process.exit(1)
  }
  const result = JSON.parse(line.slice('SMOKE_RESULT '.length))
  // The window look each machine gets, pass or fail, so CI's Windows
  // runner records it (US-190).
  for (const l of output.split('\n')) if (l.startsWith('smoke look: ')) console.log(l)
  // A failed check's own explanation ("smoke <check>: ...") is the only
  // way to read a failure on a machine nobody can sit at (CI's Windows
  // runner); relay those lines and the failed progress lines.
  if (!result.ok) {
    const why = output
      .split('\n')
      .filter((l) => /^smoke [A-Za-z]+:/.test(l) || /^smoke: [A-Za-z]+=false/.test(l))
    if (why.length > 0) console.error(why.join('\n'))
  }

  // Second boot through the REAL quit path (app.quit, not app.exit): the
  // process must exit on its own. Regression guard for quit hangs caught
  // live on 2026-09-05 (overlay closable:false blocked every quit).
  const quitChild = spawn(electronPath, ['.'], {
    cwd: root,
    env: { ...process.env, MURMUR_QUIT_TEST: '1' },
    stdio: 'ignore'
  })
  const quitTimer = setTimeout(() => quitChild.kill('SIGKILL'), 30_000)
  quitChild.on('close', (quitCode, signal) => {
    clearTimeout(quitTimer)
    result.checks.quitPath = quitCode === 0 && signal === null
    result.ok = result.ok && result.checks.quitPath
    console.log(`SMOKE_RESULT ${JSON.stringify(result)}`)
    process.exit(code === 0 && result.ok ? 0 : 1)
  })
})
