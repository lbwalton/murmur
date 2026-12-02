// SPDX-License-Identifier: GPL-3.0-only
import React from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Boundary, ROOT_OPTIONS } from './Boundary'
import { asLook } from '../../shared/look'
import { markScrollbars } from './scroller'
import { wearFromAddress } from './themeWear'
import './styles.css'

// Windows holds the window's glass sheet against a white page (US-190,
// tokens.css), so the page marks Windows before its first paint.
if (navigator.platform.startsWith('Win')) document.documentElement.dataset.os = 'win'

// The window's look (US-150) rides in the address, so the first paint
// wears it. From then on App is its 1 writer (US-191): it asks main for
// the truth (a revived page keeps an old address), hears every change,
// and puts the look on in the same pass as the painting, so a switch
// between Painting, Desktop and Solid never shows a frame of either
// without the other.
const known = asLook(new URLSearchParams(window.location.search).get('look'))
if (known) document.documentElement.dataset.look = known
// The theme (US-151) rides along, so the first paint is in it too.
wearFromAddress(window.location.search)

// A system that always shows scroll bars (a mouse, or the setting) gives
// the page a gutter that paints as its own solid strip beside the glass.
// Only then does the look draw the scroll bar itself; trackpad overlay
// bars are left as they are.
// The page's box is drawn once settings arrive, so App marks them again
// then (scroller.ts).
window.addEventListener('load', markScrollbars)
window.addEventListener('focus', markScrollbars)

const container = document.getElementById('root')
if (!container) throw new Error('missing #root')
createRoot(container, ROOT_OPTIONS).render(
  <React.StrictMode>
    <Boundary kind="window" where="the window">
      <App />
    </Boundary>
  </React.StrictMode>
)
