// SPDX-License-Identifier: GPL-3.0-only
// The ?ref= tag rides from page to page and onto the download buttons
// (US-195), so a tagged link counts even when the visitor reads first.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { carry, cleanRef } from './src/ref'

const PAGE = 'https://murmurapp.app/docs/?ref=reddit'

describe('cleanRef', () => {
  it('keeps a tag the way the /dl counter does', () => {
    expect(cleanRef('Reddit')).toBe('reddit')
    expect(cleanRef(' meta ad #1 ')).toBe('meta-ad-1')
    expect(cleanRef('x'.repeat(60))).toBe('x'.repeat(40))
    expect(cleanRef('')).toBeNull()
    expect(cleanRef('---')).toBeNull()
    expect(cleanRef(null)).toBeNull()
  })
})

describe('carry', () => {
  it('puts the tag on the download buttons', () => {
    expect(carry('https://murmurapp.app/dl/mac', PAGE, 'reddit')).toBe('https://murmurapp.app/dl/mac?ref=reddit')
    expect(carry('https://murmurapp.app/dl/windows', PAGE, 'reddit')).toBe('https://murmurapp.app/dl/windows?ref=reddit')
    expect(carry('https://murmurapp.app/dl', PAGE, 'reddit')).toBe('https://murmurapp.app/dl?ref=reddit')
  })

  it('puts the tag on links to other pages, keeping their spot', () => {
    expect(carry('/docs/download/', PAGE, 'reddit')).toBe('https://murmurapp.app/docs/download/?ref=reddit')
    expect(carry('/#download', PAGE, 'reddit')).toBe('https://murmurapp.app/?ref=reddit#download')
    expect(carry('/', PAGE, 'reddit')).toBe('https://murmurapp.app/?ref=reddit')
    expect(carry('https://murmurapp.app/privacy/', PAGE, 'reddit')).toBe('https://murmurapp.app/privacy/?ref=reddit')
  })

  it('carries the download buttons when the site runs somewhere else, like a local preview', () => {
    expect(carry('https://murmurapp.app/dl/mac', 'http://localhost:8788/?ref=reddit', 'reddit')).toBe('https://murmurapp.app/dl/mac?ref=reddit')
    expect(carry('/docs/', 'http://localhost:8788/?ref=reddit', 'reddit')).toBe('http://localhost:8788/docs/?ref=reddit')
  })

  it('keeps a link to the same page on the same address, so it scrolls instead of reloading', () => {
    expect(carry('/#download', 'https://murmurapp.app/?ref=reddit', 'reddit')).toBe('https://murmurapp.app/?ref=reddit#download')
    expect(carry('/#download', 'https://murmurapp.app/?utm_source=x&ref=Reddit', 'reddit')).toBe('https://murmurapp.app/?utm_source=x&ref=Reddit#download')
  })

  it('leaves alone what is not a murmurapp.app page or download', () => {
    for (const href of [
      '#download',
      'https://github.com/lbwalton/murmur',
      'https://github.com/lbwalton/murmur/releases',
      'mailto:support@murmurapp.app',
      '/llms.txt',
      '/og.png',
      '/.well-known/security.txt',
      'https://murmurapp.app.evil.example/docs/',
      'blob:https://murmurapp.app/1234',
      ''
    ]) {
      expect(carry(href, PAGE, 'reddit'), href).toBeNull()
    }
  })

  it('never sends a link to another host, even one whose path starts with //', () => {
    expect(carry('/.//evil.com/', PAGE, 'reddit')).toBe('https://murmurapp.app//evil.com/?ref=reddit')
    expect(carry('//murmurapp.app/docs/', 'http://localhost:8788/?ref=reddit', 'reddit')).toBe('http://murmurapp.app/docs/?ref=reddit')
  })

  it('never overwrites a tag a link already has', () => {
    expect(carry('https://murmurapp.app/dl/mac?ref=meta-ad-1', PAGE, 'reddit')).toBeNull()
  })

  it('does nothing without a tag', () => {
    expect(carry('/docs/', 'https://murmurapp.app/', null)).toBeNull()
  })
})

describe('ref.js', () => {
  it('stores nothing on the visitor\'s computer, as the privacy page promises', () => {
    const source = readFileSync(join(__dirname, 'src', 'ref.js'), 'utf8')
    expect(source).not.toMatch(/cookie|localStorage|sessionStorage|indexedDB|caches\.|sendBeacon|fetch\(|XMLHttpRequest/)
  })
})
