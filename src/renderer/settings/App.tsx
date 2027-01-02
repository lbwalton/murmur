// SPDX-License-Identifier: GPL-3.0-only
// The settings surface. Quiet night-studio panels; the overlay pill
// stays the only loud element in the product. The settings tab is a
// rail of sections beside one scrolling column (US-069).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type {
  HotkeysStatus,
  KeyStatus,
  RingStatus,
  PermissionsStatus,
  ProviderTestResult,
  SettingsApi
} from '../../preload/settings'
import proConfig from '../../../shared/pro.json'
import { markFor, rollDelaysMs } from '../../shared/proMark'
import { type ProviderCatalog, costPer1kWords, providerForBaseUrl } from '../../shared/catalog'
import { DEFAULT_SETTINGS, type Settings } from '../../shared/settings'
import { type OverlayLook, normalizeOverlayLook } from '../../shared/overlay-state'
import { MAX_TYPING_WPM, MIN_TYPING_WPM } from '../../shared/timeback'
import { type GlassLevel, type Ground, type Motion, themeById, wornLook } from '../../shared/themes'
import { type LookState, type WindowLook, asLook, asLookState } from '../../shared/look'
import { AnalyticsView } from './AnalyticsView'
import { ApiKeys, pasteHint } from './ApiKeys'
import { HomeView } from './HomeView'
import { PageTitle } from './PageTitle'
import { focusPageScroller, markScrollbars, pageScroller } from './scroller'
import { JourneyView } from './JourneyView'
import { TryBox } from './HideWords'
import { useDictionaryFile } from './DictionaryFile'
import { HistorySettings } from './HistorySettings'
import { WizardView } from './WizardView'
import { WrapUpView } from './WrapUpView'
import { ConnectionRows, TestVerdict, afterOnePass, testVerdict } from './ConnectionRows'
import { ProfileCards, RunningStrip } from './ProfileCards'
import { SavedKeys } from './SavedKeys'
import { type KeysKnown, connectionsNow } from '../../shared/profiles'
import { CleanupShares } from './CleanupShares'
import { PlainHttpNote } from './PlainHttpNote'
import { UpdatesRow } from './UpdatesRow'
import { MicRow } from './MicRow'
import { ShortcutsSection } from './Shortcuts'
import { NotesPanel } from './NotesPanel'
import { type ProblemOpen, ProblemReport, sectionInView } from './ProblemReport'
import { KeepCurrentRows } from './LearnPanel'
import { TransformPanel } from './TransformPanel'
import { type RailSection, SettingsRail } from './SettingsRail'
import { WaveTiles } from './WaveTiles'
import { ThemeTiles } from './ThemeTiles'
import { SceneBackdrop } from './ScenePainting'
import { usePaperWear } from './usePaperWear'
import { WEAR_STEPS } from '../../shared/paperWear'
import { paintingWears, wearTheme } from './themeWear'
import { groundDesc, groundRow, groundToSave } from './groundRow'
import { LoopLevelSlider } from './LoopLevelRow'
import { Insignia, TabStroke } from './HeaderMarks'
import { HeaderProMark, ProMark } from './ProMark'
import { HISTORY_CLEARED } from './HomeView'
import { FinishSetup, type SetupCheck, setupStatus } from './SetupStatus'
import {
  GroupRow,
  AlsoInShortcuts,
  Group,
  ModelPicker,
  NumberSetting,
  Row,
  Section,
  SectionGuard,
  Segmented,
  Switch,
  TextSetting,
  TimeInput,
  jumpToRow
} from './controls'
import { Boundary } from './Boundary'

declare global {
  interface Window {
    murmur: SettingsApi
  }
}

const bridge = (): SettingsApi => window.murmur

const RAIL_GROUPS = [
  { id: 'essentials', label: 'essentials' },
  { id: 'features', label: 'features' },
  { id: 'app', label: 'app' }
] as const

/**
 * The header stays at the top while the page scrolls (US-097). This
 * keeps --masthead-h in step with its height (it grows if the tabs wrap
 * in a narrow window), so the settings rail sits below it and every
 * jump to a section, row, or focused control stops below it too.
 */
function watchMasthead(el: HTMLElement | null): (() => void) | undefined {
  if (!el) return undefined
  const root = document.documentElement
  const measure = (): void => {
    root.style.setProperty('--masthead-h', `${Math.ceil(el.getBoundingClientRect().height)}px`)
  }
  measure()
  const watch = new ResizeObserver(measure)
  watch.observe(el)
  return () => {
    watch.disconnect()
    root.style.removeProperty('--masthead-h')
  }
}

const FORMAT_DESC: Record<Settings['formatting']['level'], string> = {
  off: 'Raw transcript, exactly as heard.',
  light: 'Removes fillers and fixes capitals.',
  full: 'Punctuation commands plus the cleanup model.'
}

/**
 * Volume slider. Dragging fires change continuously; committing each
 * tick would flood synchronous settings writes, so the value lives
 * locally and commits when the drag settles.
 */
function VolumeSlider(props: {
  value: number
  disabled: boolean
  onCommit: (volume: number) => void
}): React.JSX.Element {
  const [draft, setDraft] = useState(Math.round(props.value * 100))
  useEffect(() => {
    setDraft(Math.round(props.value * 100))
  }, [props.value])
  const commit = (): void => {
    if (draft !== Math.round(props.value * 100)) props.onCommit(draft / 100)
  }
  return (
    <input
      type="range"
      min={0}
      max={100}
      value={draft}
      disabled={props.disabled}
      aria-label="Sound volume"
      onChange={(e) => setDraft(Number(e.target.value))}
      onPointerUp={commit}
      onBlur={commit}
    />
  )
}

/**
 * Inline add line for a pair of values, the last line of a list well.
 * multilineRight turns the second field into a textarea (snippets need
 * line breaks for sign-offs): Enter makes a new line there, Cmd or
 * Ctrl+Enter and the Add button submit.
 */
function PairAdd(props: {
  placeholderLeft: string
  placeholderRight: string
  multilineRight?: boolean
  onAdd: (left: string, right: string) => void
}): React.JSX.Element {
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')
  const canSubmit = left.trim().length > 0 && right.trim().length > 0
  const submit = (): void => {
    if (!canSubmit) return
    props.onAdd(left.trim(), right.trim())
    setLeft('')
    setRight('')
  }
  return (
    <div className="well-add">
      <input
        className="field mono-field"
        placeholder={props.placeholderLeft}
        aria-label={props.placeholderLeft}
        value={left}
        onChange={(e) => setLeft(e.target.value)}
      />
      <span className="well-arrow">→</span>
      {props.multilineRight ? (
        <textarea
          className="field mono-field well-multiline"
          placeholder={props.placeholderRight}
          aria-label={props.placeholderRight}
          rows={1}
          value={right}
          onChange={(e) => setRight(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit()
          }}
        />
      ) : (
        <input
          className="field mono-field"
          placeholder={props.placeholderRight}
          aria-label={props.placeholderRight}
          value={right}
          onChange={(e) => setRight(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
          }}
        />
      )}
      <button className="btn" onClick={submit} disabled={!canSubmit}>
        Add
      </button>
    </div>
  )
}

/** One macOS permission, a row in the macOS permissions group. */
function PermissionLine(props: {
  anchor: string
  name: string
  ok: boolean | null
  okText: string
  badText: string
  onOpen: () => void
}): React.JSX.Element {
  // A row, so search finds each permission by name (US-155).
  return (
    <div className="row" id={props.anchor} data-keywords="macos permission privacy security allow">
      <div className="row-text">
        <div className="row-label">{props.name}</div>
      </div>
      <div className="row-control">
        <div className="inline">
          {props.ok === null ? (
            <span className="well-meta">…</span>
          ) : props.ok ? (
            <span className="badge-ok">{props.okText}</span>
          ) : (
            <span className="well-meta well-meta-bad">{props.badText}</span>
          )}
          {props.ok === false && (
            <button className="btn" aria-label={`Open ${props.name} settings`} onClick={props.onOpen}>
              Open settings
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function App(): React.JSX.Element {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [keyStatus, setKeyStatus] = useState<RingStatus>({
    active: { present: false, masked: null },
    list: [],
    legacy: { present: false, masked: null }
  })
  const [test, setTest] = useState<ProviderTestResult | null>(null)
  // Starts true: until the first verdict is in (or there is no key to
  // test), the connection reads as checking, never as failing, so the
  // Finish setup card does not flash open on every launch.
  const [testing, setTesting] = useState(true)
  const [catalog, setCatalog] = useState<ProviderCatalog | null>(null)
  const [avgWpm, setAvgWpm] = useState(0)
  const [polishKeyStatus, setPolishKeyStatus] = useState<KeyStatus>({ present: false, masked: null })
  // License status lives at the app level so every surface that gates
  // on Pro (the pro panel, the profiles row) reads ONE truth and an
  // activation or deactivation updates them all at once (live-found
  // 2026-09-14: the profiles row cached its own copy from mount and
  // kept selling Get Pro to a fresh founding member).
  const [license, setLicense] = useState<import('../../main/license').LicenseStatus | null>(null)
  // The moment you buy (US-107): when Activate or Reactivate succeeds,
  // the outlined marks fill a beat apart and the header mark arrives with
  // its brush fill. Holds when that happened; 0 means it has not.
  const [arrival, setArrival] = useState(0)
  // While the header mark is lifted, the belt steps aside by this much.
  const [proLift, setProLift] = useState<number | null>(null)
  const [customPreset, setCustomPreset] = useState(false)
  const [perms, setPerms] = useState<PermissionsStatus | null>(null)
  const [hotkeys, setHotkeys] = useState<HotkeysStatus | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [captureNote, setCaptureNote] = useState<string | null>(null)
  const [pasteCapturing, setPasteCapturing] = useState(false)
  const [pasteCaptureNote, setPasteCaptureNote] = useState<string | null>(null)
  const [version, setVersion] = useState('')
  const [cosmetics, setCosmetics] = useState<import('../../shared/cosmetics').CosmeticsReport | null>(null)
  const [insignia, setInsignia] = useState<{ belt: string; label: string; stripes: number; founder: boolean } | null>(null)
  const [page, setPage] = useState<'home' | 'analytics' | 'wrapup' | 'journey' | 'setup'>('home')
  const [wizardOpen, setWizardOpen] = useState(false)
  const offeredWizard = useRef(false)
  const autoTested = useRef(false)
  // Report a problem (US-182): open from the System row or the tray.
  const [problem, setProblem] = useState<ProblemOpen | null>(null)
  const problemSeq = useRef(0)
  const problemOpenRef = useRef(false)
  problemOpenRef.current = problem !== null
  const placeRef = useRef({ page, wizardOpen, hideWords: false })
  placeRef.current = { page, wizardOpen, hideWords: settings?.history.hideWords ?? false }
  /** Where the person is looking: the page, and the section on Settings. */
  const problemView = useCallback(() => {
    const place = placeRef.current
    if (place.wizardOpen) return { page: 'wizard', section: null }
    return { page: place.page, section: place.page === 'setup' ? sectionInView() : null }
  }, [])
  const openProblem = useCallback(
    async (from: 'row' | 'tray'): Promise<void> => {
      // From the tray, main took the picture before the window came
      // forward; the page takes what it left, once.
      if (from === 'tray') {
        const left = await bridge().takePendingProblem()
        if (!left || problemOpenRef.current) return
        setProblem({
          id: ++problemSeq.current,
          view: problemView(),
          shot: left.shot,
          noShot: left.shot ? null : (left.why ?? 'failed'),
          hiddenAtShot: placeRef.current.hideWords
        })
        return
      }
      // From the row, the picture is taken before the panel covers the page.
      const view = problemView()
      const shot = await bridge().captureProblemShot()
      setProblem({ id: ++problemSeq.current, view, shot, noShot: shot ? null : 'failed', hiddenAtShot: placeRef.current.hideWords })
    },
    [problemView]
  )
  useEffect(() => {
    // A tray click on a window still loading leaves it waiting: ask once
    // on mount, then each time main says there is one.
    void openProblem('tray')
    return bridge().onProblemOpen(() => void openProblem('tray'))
  }, [openProblem])

  const refresh = useCallback(async () => {
    const b = bridge()
    const [s, k, p, h] = await Promise.all([
      b.getSettings(),
      b.getApiKeyStatus(),
      b.getPermissions(),
      b.getHotkeysStatus()
    ])
    setSettings(s)
    setKeyStatus(k)
    setPerms(p)
    setHotkeys(h)
    return k
  }, [])

  // Each test carries a number, and a base URL change bumps it too, so
  // a verdict that lands late (an overlapping test, or one earned
  // against the provider just switched away from) is dropped instead of
  // vouching for the wrong key.
  const testSeq = useRef(0)
  // pressed: a press of Test, which shows the sheen's whole pass even
  // when the provider answers sooner; the checks setup runs by itself
  // land as soon as they can.
  const runTest = useCallback(async (pressed = false): Promise<void> => {
    const seq = ++testSeq.current
    setTesting(true)
    try {
      const result = await (pressed ? afterOnePass(bridge().testProvider()) : bridge().testProvider())
      if (seq === testSeq.current) setTest(result)
    } finally {
      if (seq === testSeq.current) setTesting(false)
    }
  }, [])

  /** Re-read the key ring, then give setup a verdict for the active key
   *  (or stop waiting on one when there is none). */
  const recheckKey = useCallback(async (): Promise<void> => {
    const seq = ++testSeq.current
    setTest(null)
    setTesting(true)
    const k = await bridge().getApiKeyStatus()
    // A save or another recheck that started meanwhile owns the verdict.
    if (seq !== testSeq.current) return
    setKeyStatus(k)
    if (k.active.present) await runTest()
    else setTesting(false)
  }, [runTest])

  useEffect(() => {
    // The recap notification lands on the wrap-up page.
    const unNav = bridge().onNavigate((target) => {
      if (target === 'wrapup') setPage('wrapup')
      // A suggestion's notification lands on the suggestions (US-185).
      if (target === 'dictionary') {
        setPage('setup')
        requestAnimationFrame(() => requestAnimationFrame(() => jumpToRow('row-learn-fixes', { tone: 'glow' })))
      }
    })
    void bridge().appVersion().then(setVersion)
    void bridge().getCatalog().then(setCatalog)
    void bridge()
      .getAnalytics()
      .then((a) => setAvgWpm(a.lifetime.avgWpm))
    void bridge().getPolishKeyStatus().then(setPolishKeyStatus)
    void bridge().getLicenseStatus().then(setLicense)
    const loadCosmetics = (): void => {
      void Promise.all([bridge().getCosmetics(), bridge().getRankProgress()]).then(([c, p]) => {
        setCosmetics(c)
        setInsignia({
          belt: p.rank.belt,
          label: p.rank.label,
          stripes: p.rank.belt === 'red' ? 0 : p.rank.stripes,
          founder: p.founder
        })
      })
    }
    loadCosmetics()
    const unCosmetics = bridge().onHistoryAppended(() => loadCosmetics())
    // Hide words from the tray menu (US-148) lands here too.
    const unPushed = bridge().onSettingsPushed(setSettings)
    // Clear all (Settings, History) resets what the belt is counted from, so the
    // insignia and cosmetics reload then too.
    window.addEventListener(HISTORY_CLEARED, loadCosmetics)
    void refresh().then((k) => {
      // Health needs a connection verdict: test once automatically when
      // a key is already saved. With no key there is nothing to wait on.
      // (A second mount in development leaves the first test running.)
      if (!k.active.present) {
        setTesting(false)
      } else if (!autoTested.current) {
        autoTested.current = true
        void runTest()
      }
      // Fresh profiles get the guided path once, automatically.
      if (!offeredWizard.current) {
        offeredWizard.current = true
        void bridge()
          .getSettings()
          .then((s) => {
            if (!s.onboarding.completed && !k.active.present) setWizardOpen(true)
          })
      }
    })
    const timer = setInterval(() => {
      void bridge().getPermissions().then(setPerms)
      void bridge().getHotkeysStatus().then(setHotkeys)
    }, 3000)
    return () => {
      clearInterval(timer)
      unNav()
      unCosmetics()
      unPushed()
      window.removeEventListener(HISTORY_CLEARED, loadCosmetics)
    }
  }, [refresh, runTest])

  const update = async (partial: Partial<Settings>): Promise<void> => {
    setSettings(await bridge().updateSettings(partial))
    setHotkeys(await bridge().getHotkeysStatus())
  }

  // Pro's small records change one field at a time from different places
  // (the header mark, Home, the Pro section), so they send only that
  // field: the store deep-merges, and two near-simultaneous writes can
  // never undo each other with a stale copy of the rest.
  const updatePro = useCallback(async (patch: Partial<Settings['pro']>): Promise<void> => {
    setSettings(await bridge().updateSettings({ pro: patch } as unknown as Partial<Settings>))
  }, [])

  const activated = (): void => {
    setArrival(Date.now())
    void updatePro({ offerDone: true, thanksPending: true })
  }

  // The marks roll in from the top of the window down (LB, 2026-10-23):
  // the header's mark starts at once, then each mark on screen one step
  // after the one above it. Set before paint, so none starts out of turn.
  // The 3 marks that can arrive (the rail, Profiles, the section title)
  // are all on the page when the purchase lands, so the order is set once.
  useLayoutEffect(() => {
    if (!(arrival > 0 && Date.now() - arrival < 3000)) return
    const marks = [...document.querySelectorAll<HTMLElement>('.pro-mark-arrive')]
      .map((el) => ({ el, place: el.getBoundingClientRect() }))
      .filter(({ place }) => place.height > 0 && place.bottom > 0 && place.top < window.innerHeight)
    const delays = rollDelaysMs(marks.map(({ place }) => place))
    marks.forEach(({ el }, i) => {
      el.style.animationDelay = `${delays[i]}ms`
    })
  }, [arrival])

  // What the window wears (US-151): the saved theme once its belt (and,
  // for a Pro theme, the license) allows it, else night studio; glass
  // other than Clear needs Pro. Until both are known the saved pick is
  // trusted, as the first paint wore it from the address.
  // The window's look from main (glass or solid), the look the system can
  // give, and why it is solid (US-191). The first paint wore the look
  // from the address; main is asked for the truth, since a revived page
  // keeps an old address, and tells of every change.
  const [look, setLook] = useState<{ look: WindowLook | null; system: WindowLook | null; reason: string | null }>(() => {
    const q = new URLSearchParams(window.location.search)
    const first = asLook(document.documentElement.dataset.look)
    return { look: first, system: asLook(q.get('system')) ?? first, reason: null }
  })
  useEffect(() => {
    const take = (state: LookState): void => {
      const known = asLookState(state)
      if (known) setLook(known)
    }
    void bridge().getLook().then(take)
    return bridge().onLookChanged(take)
  }, [])
  // Solid picked under Behind the cards (US-191). Until settings arrive,
  // the address says.
  const solidPicked = settings
    ? settings.cosmetics.ground === 'solid'
    : new URLSearchParams(window.location.search).get('solid') === '1'
  // The look the page wears. Solid picked wears solid at once, whichever
  // of main's look and the saved pick lands first; otherwise main's word.
  const windowLook: WindowLook | null = solidPicked ? 'solid' : look.look
  const worn = settings
    ? wornLook(
        settings.cosmetics,
        cosmetics ? cosmetics.uiThemes.filter((t) => t.unlocked).map((t) => t.id) : null,
        license ? license.pro : true
      )
    : null
  // A paper theme wears through the day (US-186), with today's painting.
  const paperWear = usePaperWear(paintingWears(worn?.scene))
  // The look and the painting go on in the same pass (US-191): App is the
  // only writer of data-look after the first paint (main.tsx), so a
  // switch never shows the bare desktop for a frame.
  useLayoutEffect(() => {
    if (worn) wearTheme(worn, paperWear)
    if (windowLook) document.documentElement.dataset.look = windowLook
  }, [worn?.theme, worn?.glass, worn?.scene, paperWear, windowLook])
  const wornTheme = themeById(worn?.theme ?? '')

  // A base URL change resets what no longer holds: the sticky Custom
  // pick (whole-config actions land on real presets and the select
  // must tell the truth) and the connection verdict (a green
  // "connected" earned against the OLD provider would otherwise keep
  // vouching for the new one; live-found 2026-09-14 with a Groq key
  // shown connected under an OpenAI base URL).
  const prevBaseUrl = useRef<string | null>(null)
  useEffect(() => {
    const current = settings?.provider.baseUrl ?? null
    if (prevBaseUrl.current !== null && current !== null && current !== prevBaseUrl.current) {
      setCustomPreset(false)
      // The ring speaks per provider: a switch changes whose key the
      // active slot describes, so stale status must never linger
      // (live-found 2026-09-17: a Groq mask under a Mistral label with
      // a green Mistral key saved chip). The new provider's own saved
      // key is then tested, so a healthy switch folds setup away again.
      void recheckKey()
    }
    prevBaseUrl.current = current
  }, [settings?.provider.baseUrl, recheckKey])

  // The speech test names the models it checked (US-154), so a new model
  // gets a fresh check instead of a verdict about the old one.
  const testedModels = settings ? `${settings.provider.sttModel}\n${settings.provider.llmModel}\n${settings.polish.enabled}` : null
  const prevModels = useRef<string | null>(null)
  useEffect(() => {
    if (prevModels.current !== null && testedModels !== null && testedModels !== prevModels.current && keyStatus.active.present) {
      void runTest()
    }
    prevModels.current = testedModels
  }, [testedModels, runTest])

  // A new tab starts at its top, where the Finish setup card lives.
  // The page's box takes the keyboard unless something in it has it, so
  // the scroll keys work right after a tab click; the wizard and the
  // first paint after settings load count as a new page too.
  const drawn = settings !== null
  useEffect(() => {
    pageScroller()?.scrollTo(0, 0)
    markScrollbars()
    focusPageScroller()
  }, [page, drawn, wizardOpen])

  // Resolves once the key is stored, so the field clears at once; the
  // connection test runs on behind it.
  const saveKey = async (key: string): Promise<void> => {
    if (key.trim().length === 0) return
    testSeq.current++
    setTest(null)
    setTesting(true)
    try {
      setKeyStatus(await bridge().setApiKey(key.trim()))
    } catch (error) {
      // The store refused (encryption unavailable): nothing was saved,
      // so setup must say so rather than read checking forever.
      void recheckKey()
      throw error
    }
    void runTest()
  }

  const startCapture = async (): Promise<void> => {
    if (capturing) return
    setCapturing(true)
    setCaptureNote(null)
    try {
      const result = await bridge().captureHotkey()
      if (result.ok) {
        await refresh()
      } else if (result.reason === 'needs-modifier') {
        setCaptureNote('single letters would fire while typing; add Ctrl, Alt, Shift, or Cmd (F-keys can stand alone)')
      } else {
        setCaptureNote('not captured; click and try again, Esc cancels')
      }
    } finally {
      setCapturing(false)
    }
  }

  const startPasteCapture = async (): Promise<void> => {
    if (pasteCapturing) return
    setPasteCapturing(true)
    setPasteCaptureNote(null)
    try {
      const result = await bridge().captureHotkey('pasteLast')
      if (result.ok) {
        await refresh()
      } else if (result.reason === 'needs-key') {
        setPasteCaptureNote('this chord needs a regular key too, like Ctrl+F12; modifiers alone fire by accident')
      } else if (result.reason === 'collides') {
        setPasteCaptureNote('that combo contains your dictation hotkey, so holding it would start a recording; pick another')
      } else {
        setPasteCaptureNote('not captured; click and try again, Esc cancels')
      }
    } finally {
      setPasteCapturing(false)
    }
  }

  // Import and Export for Custom words (US-183). A hook, so it runs
  // before the first settings arrive.
  const wordsFile = useDictionaryFile(settings?.dictionary.length ?? 0)

  if (!settings) return <main className="shell" />

  // Over every page and the wizard too: first-run people report problems.
  const problemPanel = problem && (
    <Boundary kind="section" where="report a problem">
      <ProblemReport key={problem.id} open={problem} settings={settings} view={problemView} onClose={() => setProblem(null)} />
    </Boundary>
  )

  // Catalog-derived view of the active connections: which preset the
  // base URLs match, the model rate entries, and the pace-aware cost
  // preview. All local math; nothing here leaves the machine.
  const sttProvider = catalog ? providerForBaseUrl(catalog, settings.provider.baseUrl) : null
  // The ring is structural provenance: the active provider either has
  // its own key or it does not, and every other saved key lists under
  // its own provider. No inference, no guessing.
  const normalizeUrl = (u: string): string => u.replace(/\/$/, '')
  // The same rule the pipeline uses: its own provider counts only once
  // it has a base URL, a model, and a key (review gate, 2026-11-08).
  const polishActive =
    settings.polish.enabled && settings.polish.baseUrl !== '' && settings.polish.llmModel !== '' && polishKeyStatus.present
  const llmProvider =
    catalog && polishActive ? providerForBaseUrl(catalog, settings.polish.baseUrl) : sttProvider
  const activeLlmModel = polishActive ? settings.polish.llmModel : settings.provider.llmModel
  const costParts = catalog
    ? costPer1kWords(
        sttProvider?.sttModels.find((m) => m.id === settings.provider.sttModel) ?? null,
        llmProvider?.llmModels.find((m) => m.id === activeLlmModel) ?? null,
        catalog.estimate,
        avgWpm
      )
    : null

  if (wizardOpen) {
    return (
      <main className="shell">
        <header className="masthead" ref={watchMasthead}>
          <p className="micro-label wordmark">murmur</p>
        </header>
        <div className="page-scroll" tabIndex={-1}>
        <div className="page">
          <WizardView
            settings={settings}
            onSettings={setSettings}
            onFinish={() => {
              // The wizard tested its own connection; the settings badge
              // needs a verdict of its own. The window leaves the wizard
              // only once the key status is fresh, so setup never reads
              // the stale no-key state for a frame.
              setTesting(true)
              void update({ onboarding: { completed: true } })
                .then(() => refresh())
                .then(
                  (k) => {
                    if (k.active.present) void runTest()
                    else setTesting(false)
                  },
                  () => void recheckKey()
                )
                .finally(() => setWizardOpen(false))
            }}
          />
        </div>
        </div>
        {problemPanel}
      </main>
    )
  }

  const isMac = navigator.platform.toLowerCase().includes('mac')
  const micOk = perms?.microphone === 'granted'
  const keyOk = keyStatus.active.present
  const providerName = sttProvider?.name ?? 'your provider'
  const keyName = sttProvider?.name ?? 'API'
  const openPane = (pane: 'microphone' | 'accessibility' | 'input') => (): void =>
    void bridge().openPermissionPane(pane)

  const checks: SetupCheck[] = [
    {
      id: 'key',
      readyLabel: `${keyName} key saved`,
      state: keyOk ? 'ok' : 'bad',
      title: `Add your ${keyName} key`,
      desc: 'murmur needs it to turn speech into text.',
      action: { label: 'Add key', primary: true, onClick: () => jumpToRow('row-key', { focus: true }) }
    },
    {
      id: 'conn',
      readyLabel: 'Provider connected',
      state: !keyOk ? 'waiting' : testing ? 'pending' : test?.ok ? 'ok' : 'bad',
      title: !keyOk
        ? 'Check the connection'
        : testing
          ? 'Checking the connection'
          : test
            ? 'The connection failed'
            : 'Test the connection',
      desc: !keyOk
        ? 'Runs by itself once the key is saved.'
        : testing
          ? `Asking ${providerName} whether the key works.`
          : test
            ? test.detail
            : `Checks the key in use against ${providerName}.`,
      action: keyOk && !testing ? { label: 'Test', onClick: () => void runTest(true) } : undefined
    },
    ...(isMac
      ? [
          {
            id: 'mic',
            readyLabel: 'Microphone',
            state: perms === null ? 'pending' : micOk ? 'ok' : 'bad',
            title: 'Allow the microphone',
            desc:
              perms?.microphone === 'not-determined'
                ? 'murmur asks the first time you dictate. Try it once to answer.'
                : 'Allow murmur under Microphone in System Settings.',
            action:
              perms?.microphone === 'not-determined'
                ? { label: 'Try it', onClick: () => jumpToRow('row-try-it', { focus: true }) }
                : { label: 'Open settings', ariaLabel: 'Open Microphone settings', onClick: openPane('microphone') }
          } satisfies SetupCheck,
          {
            id: 'axs',
            readyLabel: 'Accessibility',
            state: perms === null ? 'pending' : perms.accessibility ? 'ok' : 'bad',
            title: 'Allow Accessibility',
            desc: 'Lets murmur press Cmd+V to put text at your cursor.',
            action: { label: 'Open settings', ariaLabel: 'Open Accessibility settings', onClick: openPane('accessibility') }
          } satisfies SetupCheck,
          {
            id: 'input',
            readyLabel: 'Input monitoring',
            state: perms === null ? 'pending' : perms.inputMonitoring ? 'ok' : 'bad',
            title: 'Allow Input monitoring',
            desc: 'Lets your hotkey work in every app. Quit and reopen murmur after allowing it.',
            action: { label: 'Open settings', ariaLabel: 'Open Input monitoring settings', onClick: openPane('input') }
          } satisfies SetupCheck
        ]
      : []),
    {
      id: 'hotkey',
      readyLabel: 'Hotkey ready',
      state: hotkeys === null ? 'pending' : hotkeys.bindingValid ? 'ok' : 'bad',
      title: 'Set a working hotkey',
      desc: 'The current combo cannot be armed. Capture a new one.',
      action: { label: 'Set hotkey', onClick: () => jumpToRow('row-hotkey') }
    }
  ]
  const status = setupStatus(checks)
  const failing = (...ids: string[]): boolean =>
    checks.some((c) => ids.includes(c.id) && c.state === 'bad')

  // The outlined marks fill once right after a purchase.
  const arriving = arrival > 0 && Date.now() - arrival < 3000
  const offerMark = markFor('offer', license)
  // Beside a title that already says murmur Pro, the mark is decorative.
  const proMark = (size?: 'md', decorative?: boolean): React.ReactNode =>
    offerMark === 'none' ? undefined : (
      <ProMark state={offerMark} size={size} arrive={arriving} decorative={decorative} />
    )

  const railSections: RailSection[] = [
    { id: 'provider', title: 'Provider and keys', group: 'essentials', alert: failing('key', 'conn') },
    { id: 'dictation', title: 'Dictation', group: 'essentials', alert: failing('hotkey') },
    { id: 'shortcuts', title: 'Shortcuts', group: 'essentials' },
    { id: 'dictionary', title: 'Dictionary', group: 'essentials' },
    { id: 'notes', title: 'Notes', group: 'features' },
    { id: 'transform', title: 'Transform', group: 'features' },
    { id: 'timeback', title: 'Time back and recap', group: 'features' },
    { id: 'history', title: 'History', group: 'app' },
    { id: 'look', title: 'Look', group: 'app' },
    { id: 'system', title: 'System', group: 'app', alert: failing('mic', 'axs', 'input') },
    { id: 'pro', title: 'murmur Pro', group: 'app', mark: proMark(undefined, true) }
  ]

  // The chosen accent recolors data emphasis across the GUI (progress
  // and gate fills) via one CSS variable; the analytics chart is ink. Amber stays reserved for
  // live states, so the default accent keeps the quiet cream look.
  const guiAccent = ((): string | null => {
    if (!settings || !cosmetics) return null
    const id = settings.cosmetics.accent
    if (id === 'amber') return null
    const item = cosmetics.accents.find((a) => a.id === id)
    if (!item?.unlocked) return null
    if (item.id === 'belt' || !item.color) return cosmetics.beltColor
    return item.color
  })()

  // What the window knows about saved keys, for the strip, the cards,
  // and Saved keys: the ring's base URLs and the cleanup slot's key.
  const keysKnown: KeysKnown = {
    ring: keyStatus.list.map((entry) => entry.baseUrl),
    cleanupKey: polishKeyStatus.present
  }
  const speechVerdict = test ? testVerdict(test, providerName) : null
  const nowRunning = connectionsNow(settings, keysKnown)
  const sharesCleanup = nowRunning['notes sorting'] !== null || nowRunning.Transform !== null
  // After a key in Saved keys is replaced or removed: the ring's list,
  // the cleanup slot's key, and a fresh verdict when it was speech's.
  const afterKeyChange = async (baseUrl: string): Promise<void> => {
    setPolishKeyStatus(await bridge().getPolishKeyStatus())
    if (normalizeUrl(baseUrl) === normalizeUrl(settings.provider.baseUrl)) await recheckKey()
    else setKeyStatus(await bridge().getApiKeyStatus())
  }
  // Smart lists and Apply corrections only act at Full: until then
  // their rows wait and say so (US-155).
  const needsFull = settings.formatting.level === 'full' ? undefined : 'needs Full formatting'
  const providerDiffers =
    settings.provider.baseUrl !== DEFAULT_SETTINGS.provider.baseUrl ||
    settings.provider.sttModel !== DEFAULT_SETTINGS.provider.sttModel ||
    settings.provider.llmModel !== DEFAULT_SETTINGS.provider.llmModel

  const navButton = (id: typeof page, label: string): React.JSX.Element => (
    <button
      className={`nav-btn ${page === id ? 'nav-active' : ''}`}
      aria-current={page === id ? 'page' : undefined}
      onClick={() => setPage(id)}
    >
      {label}
      {page === id && <TabStroke tab={id} />}
    </button>
  )

  return (
    <main
      className="shell"
      style={guiAccent ? ({ '--gui-accent': guiAccent } as React.CSSProperties) : undefined}
    >
      {worn?.scene && <SceneBackdrop scene={worn.scene} theme={worn.theme} motion={worn.motion} wear={paperWear / WEAR_STEPS} />}
      <header className="masthead" ref={watchMasthead}>
        <p
          className={`micro-label wordmark${proLift !== null ? ' pro-lifting' : ''}`}
          style={proLift !== null ? ({ '--pro-lift-shift': `${proLift}px` } as React.CSSProperties) : undefined}
        >
          murmur
          {markFor('header', license) === 'filled' && (
            <HeaderProMark
              enabled={settings.pro.dailyPaint}
              lastPaintDay={settings.pro.lastPaintDay}
              onPlayed={(day) => void updatePro({ lastPaintDay: day })}
              arrival={arrival}
              onLift={setProLift}
            />
          )}
          {insignia && (
            <Insignia belt={insignia.belt} stripes={insignia.stripes} label={insignia.label} founder={insignia.founder} />
          )}
        </p>
        <nav className="nav" aria-label="Pages">
          {navButton('home', 'home')}
          {navButton('analytics', 'analytics')}
          {navButton('wrapup', 'wrap-up')}
          {navButton('journey', 'journey')}
          {navButton('setup', 'settings')}
          {status === 'bad' && page !== 'setup' && <span className="nav-alert">✗</span>}
        </nav>
      </header>

      {/* The page scrolls in its own box under the bar (US-150, round 2). */}
      <div className="page-scroll" tabIndex={-1}>
      {/* Stays mounted across page switches: a page's cleanup that throws
          as it closes is logged here, never shown over the next page or
          the window (review gate). */}
      <Boundary kind="page" where="a page as it closed" logOnly>
        {page !== 'setup' && (
          <div className={page === 'home' ? 'page page-wide' : 'page'}>
            {/* Keyed by page: leaving a page that hit a problem and coming
                back tries it again (US-163). */}
            <Boundary key={page} kind="page" where={`page ${page}`}>
              {page === 'home' && (
                <HomeView
                  settings={settings}
                  onUpdateSettings={update}
                  license={license}
                  onUpdatePro={updatePro}
                  pasteArmed={hotkeys?.pasteBindingValid !== false}
                  onSeePro={() => {
                    setPage('setup')
                    // The settings column is hidden until the page switch paints.
                    requestAnimationFrame(() => requestAnimationFrame(() => jumpToRow('row-license-key', { focus: true })))
                  }}
                  onOpenHistory={() => {
                    setPage('setup')
                    requestAnimationFrame(() => requestAnimationFrame(() => jumpToRow('row-keep-history', { focusControl: true })))
                  }}
                />
              )}
              {page === 'analytics' && <AnalyticsView hotkey={settings.hotkey.binding} />}
              {page === 'wrapup' && <WrapUpView typingWpm={settings.timeBack.typingWpm} hotkey={settings.hotkey.binding} hideWords={settings.history.hideWords} />}
              {page === 'journey' && <JourneyView hotkey={settings.hotkey.binding} accent={guiAccent} />}
            </Boundary>
          </div>
        )}
      </Boundary>

      {/* Settings stay mounted while hidden, so half-typed drafts and
          capture notes survive a trip to another tab. */}
      <div className="settings-layout" style={{ display: page === 'setup' ? undefined : 'none' }}>
        <SettingsRail
          sections={railSections}
          groups={RAIL_GROUPS}
          checks={checks}
          status={status}
          visible={page === 'setup'}
        />

        <div className="settings-content">
          <PageTitle title="Settings" sub="How murmur listens, where your words go, and how it looks." />
          {status === 'bad' && <FinishSetup checks={checks} />}

          <Section
            id="provider"
            title="Provider and keys"
            sub="Where your voice is transcribed and cleaned up, and the keys murmur uses to get there."
          >
            <RunningStrip settings={settings} catalog={catalog} keys={keysKnown} />
            <ProfileCards
              settings={settings}
              catalog={catalog}
              pro={license === null ? null : license.pro}
              mark={proMark()}
              onSettings={setSettings}
              onKeysChanged={() =>
                // A profile that brings back a missing key needs a
                // verdict; a base URL change rechecks on its own.
                void bridge()
                  .getApiKeyStatus()
                  .then((k) => {
                    setKeyStatus(k)
                    if (k.active.present && !keyOk) void runTest()
                  })
              }
            />

            <Group id="speech" title="speech" sub="Turns your voice into words.">
              <Row
                label="Provider"
                anchor="row-speech-provider"
                keywords="groq openai mistral endpoint service preset custom speech transcription"
                desc={
                  customPreset || !sttProvider
                    ? 'Custom: set the address yourself, in Base URL below.'
                    : 'A preset fills in the address and its models.'
                }
              >
                <select
                  className="field"
                  aria-label="Speech provider"
                  value={customPreset ? 'custom' : (sttProvider?.id ?? 'custom')}
                  onChange={(e) => {
                    if (e.target.value === 'custom') {
                      setCustomPreset(true)
                      // Custom means the fields are yours: say so by
                      // walking the eye to the first one to edit.
                      jumpToRow('row-base-url', { tone: 'glow' })
                      return
                    }
                    const preset = catalog?.providers.find(
                      (p) => p.id === e.target.value && p.kinds.includes('stt')
                    )
                    if (!preset) return
                    setCustomPreset(false)
                    void update({
                      provider: {
                        baseUrl: preset.baseUrl,
                        sttModel: preset.sttModels[0]?.id ?? settings.provider.sttModel,
                        llmModel: preset.llmModels[0]?.id ?? settings.provider.llmModel
                      } as Settings['provider']
                    })
                    // Walk the user straight to the key field when the ring
                    // holds no key for the provider they just chose.
                    const hasKeyFor = keyStatus.list.some(
                      (entry) => normalizeUrl(entry.baseUrl) === normalizeUrl(preset.baseUrl)
                    )
                    if (!hasKeyFor) jumpToRow('row-key', { tone: 'glow' })
                  }}
                >
                  <option value="custom">Custom</option>
                  {(catalog?.providers.filter((p) => p.kinds.includes('stt')) ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Row>

              <Row
                label="Model"
                anchor="row-speech-model"
                keywords="speech model whisper transcription stt"
                desc="Pick one or type any speech model id your provider offers."
              >
                {sttProvider && sttProvider.sttModels.length > 0 ? (
                  <ModelPicker
                    label="Speech model"
                    value={settings.provider.sttModel}
                    options={sttProvider.sttModels.map((m) => m.id)}
                    onCommit={(sttModel) => void update({ provider: { sttModel } as Settings['provider'] })}
                  />
                ) : (
                  <TextSetting
                    label="Speech model"
                    value={settings.provider.sttModel}
                    listId="stt-models"
                    options={['whisper-large-v3-turbo', 'whisper-large-v3']}
                    onCommit={(sttModel) => void update({ provider: { sttModel } as Settings['provider'] })}
                  />
                )}
              </Row>

              <Row
                label="Base URL"
                anchor="row-base-url"
                keywords="endpoint address proxy local server speech"
                desc="Where speech goes: any OpenAI-compatible endpoint, such as OpenAI, a proxy, or a local server. Test the key after changing it."
              >
                <TextSetting
                  wide
                  label="Speech base URL"
                  value={settings.provider.baseUrl}
                  placeholder="https://api.groq.com/openai/v1"
                  onCommit={(baseUrl) => void update({ provider: { baseUrl } as Settings['provider'] })}
                />
              </Row>
              <PlainHttpNote url={settings.provider.baseUrl} />

              <Row
                label="Key"
                anchor="row-key"
                block
                indent
                keywords="api key token secret password test connection verify"
                desc={`Encrypted on this computer and sent only to ${providerName}. Test checks it, and the model, with ${providerName}.`}
              >
                <ApiKeys
                  providerName={sttProvider?.name ?? 'Custom'}
                  keyUrl={sttProvider?.keyUrl?.replace('https://', '') ?? null}
                  placeholder={sttProvider?.id === 'groq' ? 'gsk_…' : sttProvider ? pasteHint(sttProvider.name) : 'paste your key'}
                  active={keyStatus.active}
                  others={[]}
                  legacy={keyStatus.legacy}
                  onSave={saveKey}
                  onRemoveActive={() => void bridge().clearApiKey().then(() => recheckKey())}
                  onRemoveOther={(baseUrl) => void bridge().removeKeyFor(baseUrl).then(setKeyStatus)}
                  onAssignLegacy={() => void bridge().assignLegacyKey().then(() => recheckKey())}
                  onRemoveLegacy={() => void bridge().removeLegacyKey().then(setKeyStatus)}
                />
                <div className="key-line key-line-end">
                  <button
                    className="btn btn-test"
                    aria-label="Test speech connection"
                    aria-busy={testing && keyOk}
                    onClick={() => {
                      if (!testing) void runTest(true)
                    }}
                    disabled={!keyOk}
                  >
                    Test
                  </button>
                </div>
                <TestVerdict testing={testing && keyOk} verdict={speechVerdict} />
              </Row>
            </Group>

            <Group
              id="cleanup"
              title="cleanup"
              sub="Tidies the words before they land, at Full formatting."
              note={
                sharesCleanup ? <CleanupShares settings={settings} catalog={catalog} keys={keysKnown} /> : undefined
              }
            >
              <ConnectionRows
                value={settings.polish}
                catalog={catalog}
                keyStatus={polishKeyStatus}
                onKeyStatus={(status) => {
                  setPolishKeyStatus(status)
                  void bridge().getApiKeyStatus().then(setKeyStatus)
                }}
                onChange={(polish) => update({ polish })}
                labels={{
                  connection: 'Runs on',
                  connectionDesc:
                    'Its own provider runs cleanup with its own key: OpenAI, Mistral, DeepSeek, or OpenRouter for Claude, Gemini and Grok.',
                  sameOption: 'Same as speech',
                  separateOption: 'Its own provider',
                  ariaName: 'Cleanup',
                  provider: 'Provider',
                  baseUrl: 'Base URL',
                  model: 'Model',
                  key: 'Key',
                  keyDesc: "Paste this provider's key. Until it is saved, cleanup runs on speech.",
                  sharedDesc: 'The same provider as speech, so it uses the speech key.'
                }}
                sharedWith={[settings.provider.baseUrl]}
                anchor="row-cleanup-connection"
                api={{
                  setKey: (key) => bridge().setPolishKey(key),
                  clearKey: () => bridge().clearPolishKey(),
                  status: () => bridge().getPolishKeyStatus(),
                  test: () => bridge().testPolishProvider(),
                  models: () => bridge().listModels('cleanup'),
                  openModelsPage: (id) => void bridge().openModelsPage(id)
                }}
                whenSame={
                  <Row
                    label="Model"
                    anchor="row-cleanup-model"
                    keywords="llm polish formatting cleanup model"
                    desc={`Runs on ${providerName} with the speech key. If it misbehaves, murmur falls back to built-in cleanup.`}
                  >
                    {sttProvider && sttProvider.llmModels.length > 0 ? (
                      <ModelPicker
                        label="Cleanup model"
                        value={settings.provider.llmModel}
                        options={sttProvider.llmModels.map((m) => m.id)}
                        onCommit={(llmModel) => void update({ provider: { llmModel } as Settings['provider'] })}
                      />
                    ) : (
                      <TextSetting
                        label="Cleanup model"
                        value={settings.provider.llmModel}
                        listId="llm-models"
                        options={['openai/gpt-oss-120b', 'openai/gpt-oss-20b']}
                        onCommit={(llmModel) => void update({ provider: { llmModel } as Settings['provider'] })}
                      />
                    )}
                  </Row>
                }
              />
            </Group>

            <Group
              id="keys"
              title="saved keys"
              sub="1 per provider, encrypted on this computer. Profiles pick the right one."
            >
              <SavedKeys
                list={keyStatus.list}
                settings={settings}
                catalog={catalog}
                keys={keysKnown}
                onReplace={async (baseUrl, key) => {
                  await bridge().setKeyFor(baseUrl, key)
                  await afterKeyChange(baseUrl)
                }}
                onRemove={(baseUrl) => void bridge().removeKeyFor(baseUrl).then(() => afterKeyChange(baseUrl))}
              />
            </Group>

            <Group id="cost" title="cost and defaults">
              {catalog && (
                <Row
                  label="Estimated cost"
                  anchor="row-estimated-cost"
                  block
                  keywords="price rates billing spend money"
                  desc={
                    <>
                      {sttProvider?.free
                    ? 'Free: this preset runs on your machine, nothing is billed.'
                    : costParts
                      ? `Estimated ${formatCostParts(costParts)} per 1,000 words at ${
                          avgWpm > 0 ? `your pace (${avgWpm} wpm)` : `a typical pace (${catalog.estimate.fallbackWpm} wpm)`
                        }. `
                      : 'No published rates for this setup; check your provider. '}
                  {(sttProvider ? [sttProvider, ...(llmProvider && llmProvider !== sttProvider ? [llmProvider] : [])] : [])
                    .flatMap((p) => p.nuances)
                    .join(' ')}
                  {sttProvider ? ` Rates verified ${sttProvider.verifiedOn}; estimates only, your provider bills you directly.` : ''}
                    </>
                  }
                >
                  {null}
                </Row>
              )}

              <Row
                label="Price refresh"
                keywords="rates cost catalog"
                desc="At launch, fetch the newest provider rate sheet from the murmur repo, with nothing about you attached. Off uses the rates this version shipped with."
              >
                <Switch
                  checked={settings.catalogRefresh}
                  label="Price refresh"
                  onChange={(catalogRefresh) => void update({ catalogRefresh })}
                />
              </Row>

              {providerDiffers && (
                <Row label="Groq defaults" desc="Put the speech provider, base URL, and models back to the Groq preset. Profiles and keys stay.">
                  <button
                    className="btn"
                    onClick={() =>
                      void update({
                        provider: {
                          baseUrl: DEFAULT_SETTINGS.provider.baseUrl,
                          sttModel: DEFAULT_SETTINGS.provider.sttModel,
                          llmModel: DEFAULT_SETTINGS.provider.llmModel
                        } as Settings['provider']
                      })
                    }
                  >
                    Reset
                  </button>
                </Row>
              )}
            </Group>
          </Section>

          <Section id="dictation" title="Dictation" sub="How you start talking and where the words land.">
            <Group id="hotkey" title="hotkey">
              <Row
                label="Hotkey"
                anchor="row-hotkey"
                also={<AlsoInShortcuts slug="dictation" label="Dictation" />}
                keywords="shortcut keyboard combo chord push to talk"
                desc={captureNote ?? 'Click, then press the combo. Modifiers alone work too (press and release Ctrl+Alt). Esc cancels.'}
              >
                <div className="inline">
                  <button
                    className={`field capture ${capturing ? 'capture-live' : ''}`}
                    aria-label={`Dictation hotkey, ${settings.hotkey.binding}. Click to change.`}
                    onClick={() => void startCapture()}
                  >
                    {capturing ? 'press keys…' : settings.hotkey.binding}
                  </button>
                  {settings.hotkey.binding !== DEFAULT_SETTINGS.hotkey.binding && (
                    <button
                      className="btn"
                      onClick={() => {
                        setCaptureNote(null)
                        void update({
                          hotkey: { binding: DEFAULT_SETTINGS.hotkey.binding } as Settings['hotkey']
                        })
                      }}
                    >
                      Reset
                    </button>
                  )}
                </div>
              </Row>

              <Row label="Trigger" keywords="hold toggle mode" desc="Hold while you speak, or tap to start and tap again to stop.">
                <Segmented
                  label="Trigger"
                  value={settings.hotkey.mode}
                  options={[
                    { value: 'hold', label: 'Hold to talk' },
                    { value: 'toggle', label: 'Tap to start, tap to stop' }
                  ]}
                  onChange={(mode) => void update({ hotkey: { mode } as Settings['hotkey'] })}
                />
              </Row>

              {settings.hotkey.mode === 'hold' && (
                <Row
                  label="Double-tap for hands-free"
                  keywords="hands free double tap lock long"
                  desc="Tap the hotkey twice to keep talking without holding it. Tap once more to stop, or press Escape to cancel; the take waits on Home to retry."
                >
                  <Switch
                    checked={settings.hotkey.doubleTap}
                    label="Double-tap for hands-free"
                    onChange={(doubleTap) => void update({ hotkey: { ...settings.hotkey, doubleTap } })}
                  />
                </Row>
              )}

              {settings.hotkey.mode === 'hold' && (
                <Row
                  label="Loop once it settles"
                  keywords="hands free loop ring fade faint strength level double tap"
                  desc="The loop starts at full each time you double-tap, then fades to this."
                >
                  <LoopLevelSlider
                    value={settings.overlay.loopLevel}
                    look={settings.overlay.look}
                    style={settings.overlay.style}
                    accent={guiAccent}
                    disabled={!settings.hotkey.doubleTap}
                    onCommit={(loopLevel) => void update({ overlay: { ...settings.overlay, loopLevel } })}
                  />
                </Row>
              )}
            </Group>

            <Group id="microphone" title="microphone">
              <MicRow settings={settings} onUpdate={update} />
            </Group>

            <Group id="formatting" title="formatting">
              <Row
                label="Level"
                anchor="row-formatting"
                keywords="formatting punctuation cleanup polish fillers"
                desc={FORMAT_DESC[settings.formatting.level]}
              >
                <Segmented
                  label="Formatting level"
                  value={settings.formatting.level}
                  options={[
                    { value: 'off', label: 'Off' },
                    { value: 'light', label: 'Light' },
                    { value: 'full', label: 'Full' }
                  ]}
                  onChange={(level) => void update({ formatting: { ...settings.formatting, level } })}
                />
              </Row>

              <Row
                label="Smart lists"
                waits={needsFull}
                keywords="bullets numbered"
                desc="At Full formatting, spoken sequences (first, then, then) become numbered lists, and saying bullet point or next item starts a dash line."
              >
                <Switch
                  checked={settings.formatting.smartLists}
                  label="Smart lists"
                  disabled={needsFull !== undefined}
                  describedBy={needsFull ? 'row-smart-lists-waits' : undefined}
                  onChange={(smartLists) => void update({ formatting: { ...settings.formatting, smartLists } })}
                />
              </Row>

              <Row
                label="Apply corrections"
                waits={needsFull}
                keywords="self-correction slip-up verbatim actually wait i mean"
                desc="At Full formatting, when you correct yourself (Tuesday, oh wait, I mean Wednesday), only the fix is typed. Off keeps the slip-up in."
              >
                <Switch
                  checked={settings.formatting.corrections}
                  label="Apply corrections"
                  disabled={needsFull !== undefined}
                  describedBy={needsFull ? 'row-apply-corrections-waits' : undefined}
                  onChange={(corrections) => void update({ formatting: { ...settings.formatting, corrections } })}
                />
              </Row>
            </Group>

            <Group id="landing" title="where words land">
              <Row label="Insert by" keywords="paste clipboard copy" desc="Paste puts text at your cursor. Copy only fills the clipboard.">
                <Segmented
                  label="Insert by"
                  value={settings.insertion.mode}
                  options={[
                    { value: 'paste', label: 'Paste at cursor' },
                    { value: 'copy', label: 'Copy only' }
                  ]}
                  onChange={(mode) => void update({ insertion: { mode } as Settings['insertion'] })}
                />
              </Row>

              <Row
                label="Paste last dictation"
                also={<AlsoInShortcuts slug="paste-last" label="Paste last dictation" />}
                keywords="repeat again chord shortcut hotkey keyboard"
                desc={
                  pasteCaptureNote ??
                  (settings.hotkey.pasteLastBinding !== '' && hotkeys && !hotkeys.pasteBindingValid
                    ? 'This chord is disarmed: it clashes with your dictation hotkey or the note chord, or no longer parses. Capture a new one.'
                    : 'A chord that pastes your newest dictation again, wherever your cursor is. Off until you set one; a modifier plus an F-key is safest.')
                }
              >
                <div className="inline">
                  <button
                    className={`field capture ${pasteCapturing ? 'capture-live' : ''}`}
                    aria-label="Paste last dictation chord. Click to change."
                    onClick={() => void startPasteCapture()}
                  >
                    {pasteCapturing
                      ? 'press keys…'
                      : settings.hotkey.pasteLastBinding === ''
                        ? 'not set'
                        : settings.hotkey.pasteLastBinding}
                  </button>
                  {settings.hotkey.pasteLastBinding !== '' && (
                    <button
                      className="btn btn-remove"
                      onClick={() => {
                        setPasteCaptureNote(null)
                        void update({ hotkey: { pasteLastBinding: '' } as Settings['hotkey'] })
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </Row>
            </Group>

            <GroupRow
              label="Try it"
              anchor="row-try-it"
              keywords="test dictation practice"
              desc={settings.history.hideWords ? undefined : `Click into the box, hold ${settings.hotkey.binding}, say something, release.`}
            >
              <TryBox settings={settings} className="field trybox" rows={2} label="Test dictation" />
            </GroupRow>
          </Section>

          <SectionGuard id="shortcuts" title="Shortcuts">
            <ShortcutsSection settings={settings} hotkeys={hotkeys} onUpdate={update} onRefresh={refresh} />
          </SectionGuard>

          <Section id="dictionary" title="Dictionary" sub="Words murmur should spell your way, and phrases that expand.">
            <GroupRow
              label="Custom words"
              keywords="vocabulary spelling names replacements import export csv json file list backup encoding quotes"
              desc="Names and terms the speech model misspells. Heard becomes written, whole words only, exactly your casing."
              after={wordsFile.after}
            >
              <div className="well">
                {/* An imported list can run to hundreds of words (US-183),
                    so the words scroll in their box and the add row stays
                    in reach under them. */}
                <div className="well-list">
                  {settings.dictionary.map((entry, i) => (
                    <div className="well-item" key={i}>
                      <span className="well-pair">
                        {String(entry.from ?? '')}
                        <span className="well-arrow">→</span>
                        {String(entry.to ?? '')}
                      </span>
                      <div className="well-actions">
                        <button
                          className="btn btn-remove"
                          aria-label={`Remove ${String(entry.from ?? '')}`}
                          onClick={() =>
                            void update({ dictionary: settings.dictionary.filter((_, j) => j !== i) })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <PairAdd
                  placeholderLeft="heard as…"
                  placeholderRight="written as…"
                  onAdd={(from, to) => void update({ dictionary: [...settings.dictionary, { from, to }] })}
                />
              </div>
              {wordsFile.buttons}
            </GroupRow>

            {/* The 2 ways a word murmur keeps getting wrong reaches the
                list above (US-184, US-185; LB, 2026-11-21). */}
            <Group id="keep-current" title="Keep it current">
              <KeepCurrentRows settings={settings} hotkeys={hotkeys} onUpdate={update} onRefresh={refresh} />
            </Group>

            <GroupRow
              label="Expansions"
              keywords="snippets shortcuts text replacement"
              desc="Say a trigger phrase, get a snippet: an email address, a sign-off, an intro. Inserted exactly as written; Enter starts a new line in the snippet box."
            >
              <div className="well">
                {settings.expansions.map((entry, i) => {
                  const text = String(entry.text ?? '')
                  const firstLine = text.split('\n')[0]
                  return (
                    <div className="well-item" key={i}>
                      <span className="well-pair" title={text}>
                        {String(entry.trigger ?? '')}
                        <span className="well-arrow">→</span>
                        {firstLine}
                        {firstLine !== text ? ' …' : ''}
                      </span>
                      <div className="well-actions">
                        <button
                          className="btn btn-remove"
                          aria-label={`Remove ${String(entry.trigger ?? '')}`}
                          onClick={() =>
                            void update({ expansions: settings.expansions.filter((_, j) => j !== i) })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  )
                })}
                <PairAdd
                  placeholderLeft="when I say…"
                  placeholderRight="insert…"
                  multilineRight
                  onAdd={(trigger, text) => void update({ expansions: [...settings.expansions, { trigger, text }] })}
                />
              </div>
            </GroupRow>
          </Section>

          <SectionGuard id="notes" title="Notes">
            <NotesPanel
              settings={settings}
              catalog={catalog}
              hotkeys={hotkeys}
              onUpdate={update}
              onRefresh={refresh}
              onKeysChanged={() => void bridge().getApiKeyStatus().then(setKeyStatus)}
            />
          </SectionGuard>

          <SectionGuard id="transform" title="Transform">
            <TransformPanel
              settings={settings}
              catalog={catalog}
              hotkeys={hotkeys}
              onUpdate={update}
              onRefresh={refresh}
              onKeysChanged={() => void bridge().getApiKeyStatus().then(setKeyStatus)}
            />
          </SectionGuard>

          <Section id="timeback" title="Time back and recap" sub="Your daily numbers and how time saved is counted.">
            <Group
              id="timeback"
              note={
                isMac
                  ? 'Nothing appearing? In System Settings, Notifications, allow murmur and pick the Banners style.'
                  : undefined
              }
            >
              <Row
                label="Typing speed"
                keywords="wpm words per minute"
                desc="Time back is typing at this speed minus the time you spent speaking. 40 wpm is a fair working average."
              >
                <NumberSetting
                  value={settings.timeBack.typingWpm}
                  min={MIN_TYPING_WPM}
                  max={MAX_TYPING_WPM}
                  suffix="wpm"
                  onCommit={(typingWpm) => void update({ timeBack: { ...settings.timeBack, typingWpm } })}
                />
              </Row>
              <Row
                label="Daily recap"
                keywords="notification summary evening"
                desc="A notification with your day's numbers; click it to open the wrap-up. Test sends a real one now."
              >
                <div className="inline">
                  <Switch
                    checked={settings.recap.enabled}
                    label="Daily recap"
                    onChange={(enabled) => void update({ recap: { ...settings.recap, enabled } })}
                  />
                  <TimeInput
                    label="Recap time"
                    value={settings.recap.time}
                    disabled={!settings.recap.enabled}
                    onCommit={(time) => void update({ recap: { ...settings.recap, time } })}
                  />
                  <button className="btn btn-test" onClick={() => void bridge().testRecap()}>
                    Test
                  </button>
                </div>
              </Row>
              <Row
                label="Milestone alerts"
                keywords="notification"
                desc="A notification each time today's time back crosses a 30-minute mark. Once per mark per day."
              >
                <Switch
                  checked={settings.timeBack.milestones}
                  label="Milestone alerts"
                  onChange={(milestones) => void update({ timeBack: { ...settings.timeBack, milestones } })}
                />
              </Row>
            </Group>
          </Section>

          <Section id="history" title="History" sub="What murmur keeps on this computer, for how long, and who can read it.">
            <Group id="history">
              <HistorySettings settings={settings} onUpdateSettings={update} />
            </Group>
          </Section>

          <Section id="look" title="Look" sub="The waveform pill and the window around it.">
            <Group id="look">
              <Row
                label="Waveform"
                keywords="overlay style visualizer ink dabs flecks rings ribbon bars speckle pulse"
                desc="How the pill draws your voice. Each tile is the real pill, moving to a made-up voice; locked styles show the belt that earns them."
                block
              >
                <WaveTiles
                  styles={cosmetics?.overlayStyles ?? []}
                  value={settings.overlay.style}
                  accent={guiAccent}
                  onPick={(style) => void update({ overlay: { ...settings.overlay, style } })}
                />
              </Row>

              <Row
                label="Overlay look"
                keywords="pill compact bare size preview"
                desc="Pill is the classic; compact is the same pill at two thirds; bare drops the box and keeps the waveform. Hints and errors always use the pill."
              >
                <div className="inline">
                  <Segmented<OverlayLook>
                    label="Overlay look"
                    value={settings.overlay.look}
                    options={[
                      { value: 'pill', label: 'Pill' },
                      { value: 'compact', label: 'Compact' },
                      { value: 'bare', label: 'Bare' }
                    ]}
                    onChange={(look) =>
                      void update({ overlay: { ...settings.overlay, look: normalizeOverlayLook(look) } })
                    }
                  />
                  <button className="btn" onClick={() => void bridge().previewOverlay()}>
                    Preview
                  </button>
                </div>
              </Row>

              <Row
                label="Accent"
                keywords="color colour"
                desc="Colors the waveform and progress fills. The activity wall keeps its own picker; the fourteen-day chart paints today in gold. Earned, never bought."
              >
                <div className="inline">
                  {(() => {
                    const chosen = cosmetics?.accents.find((a) => a.id === settings.cosmetics.accent)
                    const color = chosen ? (chosen.color ?? cosmetics?.beltColor) : null
                    return color ? <span className="swatch" style={{ background: color }} title={chosen?.name} /> : null
                  })()}
                  <select
                    className="field"
                    aria-label="Accent"
                    value={settings.cosmetics.accent}
                    onChange={(e) =>
                      void update({
                        cosmetics: { ...settings.cosmetics, accent: e.target.value }
                      })
                    }
                  >
                    {(cosmetics?.accents ?? []).map((item) => (
                      <option key={item.id} value={item.id} disabled={!item.unlocked}>
                        {item.unlocked ? item.name : `${item.name} (locked: ${item.hint})`}
                      </option>
                    ))}
                  </select>
                </div>
              </Row>

              <Row
                label="Theme"
                anchor="row-theme"
                keywords="theme dark light colors window scene painting night studio rice paper morning mist moonlit great wave ember red storm belt"
                desc="The window's colors, and for some themes a painting behind the cards. Belts unlock more; locked themes show what earns them."
                block
              >
                <ThemeTiles
                  themes={cosmetics?.uiThemes ?? []}
                  value={worn?.theme ?? settings.cosmetics.uiTheme}
                  pro={license?.pro ?? false}
                  proMark={proMark()}
                  onPick={(uiTheme) => void update({ cosmetics: { ...settings.cosmetics, uiTheme } })}
                />
              </Row>

              {wornTheme && !wornTheme.solid && (() => {
                const row = groundRow(Boolean(wornTheme.scene), settings.cosmetics.ground, look.system ?? 'glass')
                return (
                  <Row
                    label="Behind the cards"
                    anchor="row-ground"
                    keywords="ground scene painting desktop solid plain background gradient glow glass transparency see through"
                    desc={groundDesc(Boolean(wornTheme.scene), look.system === 'solid' ? (look.reason ?? '') : null)}
                  >
                    <Segmented<Ground>
                      label="Behind the cards"
                      value={row.value}
                      options={row.options}
                      onChange={(clicked) => {
                        const ground = groundToSave(clicked, row)
                        if (ground) void update({ cosmetics: { ...settings.cosmetics, ground } })
                      }}
                    />
                  </Row>
                )
              })()}

              <Row
                label="Glass"
                anchor="row-glass"
                mark={license?.pro ? undefined : proMark()}
                keywords="glass transparency clear soft clearest see through pro"
                desc={
                  wornTheme?.solid
                    ? `${wornTheme.name[0].toUpperCase()}${wornTheme.name.slice(1)} is paper all the way through, so it has no glass.${windowLook === 'solid' ? '' : ' Pick another theme to see through the window.'}`
                    : solidPicked
                    ? 'Behind the cards is Solid, which keeps the cards in their own ink.'
                    : !license?.pro
                    ? 'murmur Pro: Soft, Clear, or Clearest. Without Pro the glass is Clear.'
                    : windowLook === 'solid'
                      ? 'Glass levels apply when your desktop shows through the window. Here the window is solid, so the cards keep their own ink.'
                      : 'How much the cards let through. Every level keeps your words easy to read.'
                }
              >
                <Segmented<GlassLevel>
                  label="Glass"
                  value={license?.pro && !wornTheme?.solid ? settings.cosmetics.glass : 'clear'}
                  disabled={!license?.pro || windowLook === 'solid' || wornTheme?.solid === true}
                  options={[
                    { value: 'soft', label: 'Soft' },
                    { value: 'clear', label: 'Clear' },
                    { value: 'clearest', label: 'Clearest' }
                  ]}
                  onChange={(glass) => void update({ cosmetics: { ...settings.cosmetics, glass } })}
                />
              </Row>

              {wornTheme?.scene && wornTheme.motion && (
                <Row
                  label="Motion"
                  anchor="row-motion"
                  keywords="motion animation movement petals still speed"
                  desc="How fast the theme's painting moves. It only moves while murmur is in front, and stays still when your system asks for less motion."
                >
                  <Segmented<Motion>
                    label="Motion"
                    value={settings.cosmetics.motion}
                    options={[
                      { value: 'off', label: 'Off' },
                      { value: 'slow', label: 'Slow' },
                      { value: 'normal', label: 'Normal' },
                      { value: 'lively', label: 'Lively' }
                    ]}
                    onChange={(motion) => void update({ cosmetics: { ...settings.cosmetics, motion } })}
                  />
                </Row>
              )}
            </Group>
          </Section>

          <Section id="system" title="System" sub="Sounds, startup, permissions, and diagnostics.">
            <Group id="general" title="general">
              <Row label="Sounds" keywords="audio volume chime cues" desc="Quiet cues for start, stop, insert, and errors.">
                <div className="inline">
                  <VolumeSlider
                    value={settings.sounds.volume}
                    disabled={!settings.sounds.enabled}
                    onCommit={(volume) => void update({ sounds: { ...settings.sounds, volume } })}
                  />
                  <Switch
                    checked={settings.sounds.enabled}
                    label="Sounds"
                    onChange={(enabled) => void update({ sounds: { ...settings.sounds, enabled } })}
                  />
                </div>
              </Row>

              <Row
                label="Start at login"
                keywords="autostart startup launch boot"
                desc="Opens murmur in the tray when you log in. Applies to installed builds."
              >
                <Switch
                  checked={settings.autostart}
                  label="Start at login"
                  onChange={(autostart) => void update({ autostart })}
                />
              </Row>

              <UpdatesRow settings={settings} onChange={(updates) => void update({ updates })} />
            </Group>

            {isMac && (
              <Group
                id="perms"
                title="macOS permissions"
                sub="The microphone is asked for on your first dictation. After allowing Input monitoring, quit and reopen murmur."
              >
                <PermissionLine
                  anchor="row-perm-mic"
                  name="Microphone"
                  ok={perms === null ? null : micOk}
                  okText="granted"
                  badText={perms?.microphone ?? '…'}
                  onOpen={openPane('microphone')}
                />
                <PermissionLine
                  anchor="row-axs"
                  name="Accessibility"
                  ok={perms === null ? null : perms.accessibility}
                  okText="granted"
                  badText="not granted"
                  onOpen={openPane('accessibility')}
                />
                <PermissionLine
                  anchor="row-input"
                  name="Input monitoring"
                  ok={perms === null ? null : perms.inputMonitoring}
                  okText="active"
                  badText="not active"
                  onOpen={openPane('input')}
                />
              </Group>
            )}

            <Group id="help" title="help">
              <Row
                label="Diagnostics"
                keywords="log logs bug report support troubleshoot"
                desc="A local log of each dictation with no transcript text or keys, ever. Save report writes one file you can read before sharing; nothing sends on its own."
              >
                <div className="inline">
                  <button className="btn" onClick={() => void bridge().saveDiagnostics()}>
                    Save report…
                  </button>
                  <button className="btn" onClick={() => void bridge().openLogFolder()}>
                    Open log folder
                  </button>
                </div>
              </Row>

              <Row
                label="Report a problem"
                keywords="bug issue feedback problem report screenshot github broken"
                desc="Fills in a GitHub issue or an email with a screenshot of this window and the details. You see and can change every word first, and nothing goes until you send it. Also in the tray menu (the menu bar menu on a Mac)."
              >
                <button className="btn" data-problem="open" onClick={() => void openProblem('row')}>
                  Report a problem…
                </button>
              </Row>

              <Row label="Setup wizard" keywords="onboarding guide" desc="Walk the guided setup again anytime.">
                <button className="btn" onClick={() => setWizardOpen(true)}>
                  Run wizard
                </button>
              </Row>
            </Group>
          </Section>

          <Section
            id="pro"
            title="murmur Pro"
            mark={proMark('md', true)}
            sub={license && !license.pro && !license.retained ? 'Optional. One time. Verified offline.' : 'Your license, verified offline.'}
          >
            <ProSection
              status={license}
              onStatus={setLicense}
              onActivated={activated}
              dailyPaint={settings.pro.dailyPaint}
              onUpdatePro={updatePro}
            />
          </Section>
        </div>
      </div>

      <footer className="foot dim">
        murmur {version} · free software under{' '}
        <button className="link-btn" onClick={() => void bridge().openLicense()}>
          GPL-3.0-only
        </button>{' '}
        ·{' '}
        <button className="link-btn" onClick={() => void bridge().openNotices()}>
          open source notices
        </button>{' '}
        · copyright Eze Media LLC
      </footer>
      </div>
      {problemPanel}
    </main>
  )
}

function ProSection(props: {
  status: import('../../main/license').LicenseStatus | null
  onStatus: (s: import('../../main/license').LicenseStatus) => void
  /** Activate or Reactivate succeeded: the moment you buy. */
  onActivated: () => void
  dailyPaint: boolean
  onUpdatePro: (patch: Partial<Settings['pro']>) => Promise<void>
}): React.JSX.Element {
  const { status, onStatus: setStatus } = props
  const [draft, setDraft] = useState('')
  const [rejected, setRejected] = useState(false)

  if (!status) return <div />
  if (status.pro) {
    return (
      <Group id="pro">
        <Row
          label={status.founder ? 'Founding member' : 'Pro is active'}
          keywords="license key deactivate"
          desc={`${
            status.founder
              ? 'A permanent ten percent discount on every future paid product is yours, cloud included. '
              : ''
          }Thank you for supporting free software; belts stay earned, never bought. Supporter since ${new Date(
            status.since
          ).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}. Deactivate previews the free experience; your key stays saved here.`}
        >
          <button className="btn" onClick={() => void bridge().deactivateLicense().then(setStatus)}>
            Deactivate
          </button>
        </Row>
        <Row
          label="Paint the mark each day"
          keywords="pro mark badge brush strokes animation lift daily"
          desc="The first time you open murmur each day, brush strokes paint your Pro mark in, lifted close so you can see it, and stay as the day's badge. Off keeps today's brushwork still. Press the mark anytime to see it painted again."
        >
          <Switch
            checked={props.dailyPaint}
            label="Paint the mark each day"
            onChange={(next) => void props.onUpdatePro({ dailyPaint: next })}
          />
        </Row>
      </Group>
    )
  }

  if (status.retained) {
    return (
      <Group id="pro">
        <Row
          label="License key"
          keywords="pro reactivate"
          desc="Pro is deactivated, but your key is still saved on this machine. Forget key deletes it; you would need the original key to activate again."
        >
          <div className="inline">
            <button
              className="btn btn-primary"
              onClick={() =>
                void bridge()
                  .reactivateLicense()
                  .then((next) => {
                    setStatus(next)
                    if (next.pro) props.onActivated()
                  })
              }
            >
              Reactivate
            </button>
            <button className="btn btn-remove" onClick={() => void bridge().removeLicense().then(setStatus)}>
              Forget key
            </button>
          </div>
        </Row>
      </Group>
    )
  }

  const activate = async (): Promise<void> => {
    const next = await bridge().setLicenseKey(draft)
    setStatus(next)
    setRejected(!next.pro)
    if (next.pro) props.onActivated()
  }

  // The free user's Pro section is one confident block (US-107, LB's
  // pick from the canvas): why Pro exists, what it adds, the price, and
  // the key field at the foot. Still a row, so search finds it.
  return (
    <div className="panel">
      <div className="row pro-offer" id="row-license-key" data-keywords="pro buy activate purchase license key support">
        <p className="micro-label pro-offer-kicker">murmur pro</p>
        <div className="row-label pro-offer-head">Keep murmur free for everyone.</div>
        <p className="row-desc">The free app is complete and stays complete. Pro funds it, with a few extras for you.</p>
        <ul className="pro-extras">
          <li>
            <span className="pro-plus" aria-hidden="true">
              +
            </span>
            <span>
              Provider profiles <span className="dim">save a setup, switch in one click</span>
            </span>
          </li>
          <li>
            <span className="pro-plus" aria-hidden="true">
              +
            </span>
            <span>
              Early access <span className="dim">new conveniences first, then for everyone</span>
            </span>
          </li>
          <li>
            <span className="pro-plus" aria-hidden="true">
              +
            </span>
            <span>
              Priority support <span className="dim">and your name in SUPPORTERS.md</span>
            </span>
          </li>
        </ul>
        {proConfig.buyUrl && (
          <button className="btn btn-primary pro-buy" onClick={() => void bridge().openBuyPage()}>
            Get Pro, ${proConfig.price} once
          </button>
        )}
        <div className="pro-keyrow">
          <input
            className="field"
            placeholder="MURMUR-…"
            aria-label="License key"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              setRejected(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && draft.trim().length > 0) void activate()
            }}
          />
          <button className="btn" onClick={() => void activate()} disabled={draft.trim().length === 0}>
            Activate
          </button>
        </div>
        {rejected && (
          <p className="row-desc pro-rejected" role="alert">
            That key did not verify. Check for missing characters and try again.
          </p>
        )}
      </div>
    </div>
  )
}

function currencySymbol(code: string): string {
  if (code === 'USD') return '$'
  if (code === 'EUR') return '€'
  return `${code} `
}

function formatCostParts(parts: Array<{ amount: number; currency: string }>): string {
  return parts
    .map((p) => `${currencySymbol(p.currency)}${p.amount < 0.01 ? p.amount.toFixed(4) : p.amount.toFixed(2)}`)
    .join(' + ')
}
