#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-only
// Writes THIRD-PARTY-NOTICES.md for the code murmur actually ships. What
// goes in it is decided in scripts/lib/notices.js. With --check it writes
// nothing and fails when the file is behind what is installed; both dist
// scripts start with that, before a long build.
const { writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { checkNotices, thirdPartyNotices } = require('./lib/notices')

const root = join(__dirname, '..')
if (process.argv.includes('--check')) {
  try {
    checkNotices(root)
    console.log('THIRD-PARTY-NOTICES.md matches what is installed')
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
} else {
  const { text, count } = thirdPartyNotices(root)
  writeFileSync(join(root, 'THIRD-PARTY-NOTICES.md'), text)
  console.log(`THIRD-PARTY-NOTICES.md written for ${count} shipped packages`)
}
