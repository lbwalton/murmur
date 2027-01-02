# changelog

All user-facing changes, newest first, in plain language. Each release's section doubles as its GitHub release notes, and the app shows your current version's section on the home tab under what's new.

## 0.1.26 (unreleased)

- Cleanup with OpenAI's newer models on your own OpenAI key: GPT-5 and later refused a setting murmur sends, so your words came out without cleanup and nothing said why. murmur now asks again without that setting. Transform and notes sorting do the same.
- OpenAI's cheapest cleanup model is now gpt-6-luna. OpenAI shut down the old one, gpt-5-nano, on December 11, 2026. If you picked it, choose gpt-6-luna under Cleanup in Settings, Provider and keys.
- Which AI models can clean up your words: the providers guide now lists them all, from Groq, OpenAI and a model on your own computer to Claude, Gemini and Grok through OpenRouter, and Settings names the main ones beside Runs on.

## 0.1.25 (2027-01-01)

- Letters stay letters, on a Mac: now and then murmur missed the moment you let go of a key like Ctrl, so the next letters you typed set off its shortcuts, and an L could paste your last dictation. murmur now notices, asks macOS which of those keys are really down, and lets go of the stuck one. It asks only about Shift, Control, Option, and Command, never about what you type.
- Open source notices: a new link at the foot of murmur's window opens a folder with the licenses of the open source code inside murmur, from Electron and Chromium to the smallest package. The Mac app now carries all of them; before, some came only with the Windows app.
- Cost estimates match today's prices: Groq raised the price of its 2 cleanup models, so murmur's estimates for them ran low.
- A security update to js-yaml, the small package murmur's updater uses to read update files.

## 0.1.24 (2026-12-04)

- Shortcuts wait for you to let go: Fix a word, Transform and Paste last dictation now wait until you let go of their shortcut's keys before they copy or paste, so holding a 3-key shortcut a moment longer no longer ends in select a word first. The Fix a word panel opens when you let go. If you are still holding the keys after 5 seconds, the pill says let go of the keys, then try again, and nothing is copied or pasted.

## 0.1.23 (2026-12-03)

- Fix a word, steadier: if your Fix a word or Transform shortcut is a key the app in front also uses (on a Mac, Ctrl+F moves the cursor forward a character in most text boxes), its row now warns you, says what the key does there, and suggests one to use instead. The Fix a word panel opens at once, and murmur checks that your word is still selected before it pastes, so the right spelling never lands beside it.
- Lighter glass on Windows: on Windows 11, version 22H2 or newer, murmur's window now wears the same dark sheet as on a Mac, so more of your desktop shows through, and every word stays easy to read, even over a bright white page.

## 0.1.22 (2026-12-02)

- Solid behind the cards: Settings, Look, Behind the cards now offers Solid on every theme except Rice paper, next to Desktop and, on painted themes, Painting. Solid fills murmur's window with your theme's own ink and a soft gold glow, at once, with no system settings to change. Where your desktop can't show through (Reduce transparency on a Mac, Transparency effects off on Windows, or Windows older than 11 version 22H2), Desktop is greyed out with a line saying why, and it comes back by itself once it can show again.

## 0.1.21 (2026-12-01)

- Glass on Windows: on Windows 11, version 22H2 or newer, murmur's window is dark glass and your desktop shows through it, under a slightly darker sheet than on a Mac, so every word stays easy to read even over a bright white desktop. For the solid window with the gold glow, turn off Transparency effects in Windows Settings, Personalization, Colors, and murmur follows at once.

## 0.1.20 (2026-11-24)

- Themes: choose a theme under Settings, Look. Night studio stays everyone's default, and your belts earn the rest: Rice paper comes with the white belt, Morning mist and Moonlit with blue, Great wave with purple, Ember with brown, and Red storm with black. A locked tile says what earns it, and each belt theme is yours once you earn that belt, with or without murmur Pro.
- Paintings that move: Moonlit's petals drift, Great wave's swell rolls, Ember's sparks rise, and Red storm's rain falls. While you wear one, Settings, Look has 2 more rows: Motion sets Off, Slow, Normal, or Lively, and Behind the cards swaps the painting for the plain window in the theme's colors. A painting holds still whenever your system's Reduce motion is on.
- Glass levels, with murmur Pro: where your desktop shows through the window (on a Mac), Glass under Settings, Look sets how much the cards let through: Soft, Clear, or Clearest. Without Pro the glass is Clear.
- Rice paper wears with your day: as your dictations fill in today's painting, the paper ages in 4 steps. It yellows and darkens, its burnt edges deepen, and more tea stains bloom. The cards age less, so your words stay easy to read, and the next day starts on fresh paper.
- Import and export your dictionary: under the list in Settings, Dictionary, Custom words, Import… adds a whole list of names from a CSV or JSON file, and Export… saves your list to a file, to keep or to carry to another computer. Import shows you first what it would add and which spellings it would change, and nothing changes until you say so. A long list scrolls in its box, and with a long list each take sends your provider the words you just said first.
- Fix a word: select a word murmur got wrong in any app, press your Fix a word shortcut, and type how it should be written. murmur fixes it there and saves the pair to your dictionary. Set the shortcut under Settings, Dictionary, Keep it current.
- Learn from my fixes, on a Mac: off until you turn it on under Settings, Dictionary, Keep it current. murmur looks at the active text box in the app in front, normally the box it just typed into, for up to 1 minute, on your computer only, and when it sees you make the same spelling fix in 2 takes it suggests the pair. Nothing joins your dictionary until you press Add.

## 0.1.19 (2026-11-21)

- Report a problem: click the murmur icon in the menu bar (the tray on Windows) and pick Report a problem…, or find it under Settings, System. murmur takes a screenshot of its own window and fills in what we need to help: your version, your system, your providers and models, and recent log lines, with your name, folder paths, unknown web addresses, and mic names left out. You see every word before it goes. Open on GitHub opens a filled-in issue in your browser (paste the screenshot with Cmd+V, Ctrl+V on Windows), and Email it instead opens a message to support@murmurapp.app in your mail app. Nothing goes anywhere unless you send it.
- Update from the menu: Check for updates in the menu bar menu (the tray on Windows), in the murmur menu at the top of a Mac's screen, or in Settings finds a new version and downloads it, and Restart to update closes murmur, installs it, and opens it again by itself. The restart waits until your take is done, so no words are lost.
- Long notes sort all the way: a note of a few minutes goes to your provider in parts that fit its limits, and murmur waits out a short rate limit before it tries again. If a sort cannot finish, a notification says so (it names the note by its time, never by its words), and Sort again under Settings, Notes, Last note files just the lines left, never anything twice. A note you save while a long one sorts gets its own receipt right after.
- 1 task you say stays 1 checkbox: a to-do with a lead-in or a condition, like "For the garage project, remind me that after our paint tests, we will try the sealant", files as 1 item under its heading, and a word like Oh or Otherwise never becomes a checkbox of its own.
- On Windows, a long microphone name stays inside its card under Settings, Dictation: the picked name ends in ..., and the open list shows every name in full.

## 0.1.18 (2026-11-18)

- A new look on a Mac: the window is dark glass, and your desktop shows through it as blurred light and color. Every card, the sidebar, and the top bar are the same pane, and gold marks what matters now: your time back, the sidebar line you are on, and the day you are on in your dictations. Card titles sit on a small ink tag. Turn on Reduce transparency in your Mac's accessibility settings and the window goes solid with a soft gold glow, right away. Windows keeps the solid look for now.
- Home has a sidebar: search every dictation (Cmd+F, Ctrl+F on Windows), jump to any day, fold the days you are done with, and hide the sidebar with Cmd+\ (Ctrl+\ on Windows).
- What you said: when cleanup changed your words, a gold speech bubble on that take shows the words as they were heard, with anything removed struck through, and Copy what you said brings them back.
- Report this take: 1 click on a take that came out wrong opens a message in your mail app with what you said and what was typed, which you can edit before you send it. Nothing goes anywhere unless you send it.
- Each dictation's row has icons for what you said, report, and copy, and copy answers with a brushed gold check.
- Hide words: 1 switch keeps your dictated words out of murmur's windows and notifications while you share your screen or film. It sits on Home, in Settings under History, and in the tray menu (the menu bar menu on a Mac).
- Your history is encrypted on disk, with a key your system's secure storage holds (the Keychain on a Mac). It is on by default; Encrypt saved words under Settings, History turns it off.
- Keep history for now offers 24 hours and Don't keep. Under both, your stats, belts, and paintings keep counting after the words go.
- Settings, regrouped: the sidebar sorts sections into Essentials, Features, and App, and each section's rows sit together under a clear title. History settings, Clear all included, move from the bottom of Home to Settings, History.
- Shortcuts: every key combo murmur listens for, in 1 place under Settings, Shortcuts. Each shortcut's own row links back to the full list.
- Provider and keys, rebuilt around profiles: the profile you use is a card at the top, the others are a row of names, and 1 click switches speech and cleanup together. Profiles can be renamed. Speech and Cleanup each have their own group, and every saved key gets its own row with Test, like the speech key.
- The Model list shows every model your provider offers, read from the provider itself, with murmur's suggestions on top.
- Choices you can tell apart: in a switch like Cleanup runs on, the option you picked gets a lifted fill, a gold edge, and a check mark.
- Apply corrections catches more: a thought you drop halfway (forget that, never mind, you know what, hold on, start over) goes, and what you said next stays.
- Choose how updates arrive: Settings, System, Updates offers Automatic (as before), Ask first, or Off.
- Close the mic between takes, if you like: under Settings, Dictation, Microphone, set Between takes to Open the mic only when I press. Your Mac's orange dot stays off until you press; wait for the listening sound before you speak.
- A warning before plain http: murmur sends nothing to an http base URL until you confirm it, since your key and your voice would travel unencrypted. Your own computer (localhost) never asks.
- A problem in 1 part of the window now shows a short note there with a way back, and everything else keeps working. Before, it could black out the whole window until murmur restarted.
- Journey shows your level as a number, like your other stats.
- Get Pro opens checkout with the FOUNDERS code already filled in while the founders offer runs, through December 31, 2026.
- Safer by design: every request inside murmur proves it came from murmur's own pages, and each release now lists a checksum for every download and a parts list of what is inside, so IT teams can check what they install.

## 0.1.17 (2026-11-06)

- Hands-free: tap your hotkey twice and keep talking without holding it; one more tap stops the take and pastes your words. A brush loop around the pill shows the take is locked, and Escape cancels it while keeping the take for Retry on Home. A take also stops on its own after 2 minutes of quiet, at 12 minutes, when your screen locks, or from Stop hands-free in the tray menu; then nothing pastes, and your words wait in history. If your computer sleeps or murmur quits during a take, the take waits on Home for Retry. Turn it off under Settings, Dictation, Double-tap for hands-free; Loop once it settles sets how faint the loop gets.
- murmur leaves your clipboard alone: Retry, a hands-free take that stops on its own, and Stop hands-free in the tray never put your words on the clipboard, so Cmd+V (Ctrl+V on Windows) keeps pasting what you copied. Press your paste last dictation shortcut to paste the words.
- Long takes upload on ordinary home connections: murmur now waits as long as a big take needs (a 12 minute take is about 23 MB) instead of giving up after 30 seconds.
- Quiet takes stay quiet: a hands-free or tap to start take that holds only key clicks, typing, or taps on the desk is now no speech and never leaves your computer. Before, the speech model could turn it into words you never said, often in another language. murmur also drops any stretch a Whisper model scores as silence, on the models that send that score. Takes you hold down work as before.
- Brain dumps file only the item on every sort connection, decision models included: 0.1.16 trimmed the words around an item only on a chat sort.

## 0.1.16 (2026-10-27)

- Brain dumps file only the to-do or the idea: when murmur sorts a note, it files just the words that are the task or idea, and the words around them (Oh, and an idea:, I think, honestly) stay in your inbox note with everything else you said. Intro words that say when or what for, like "Tomorrow I need to buy", still sit above their items. murmur still never rewrites a word; the model only points at where each item starts and ends.
- A filler is never filed on its own: "Oh, and an idea: a rooftop party" could put "Oh" on your ideas list as an idea of its own. Words like oh, um, well, and okay now stay with the item they belong to.

## 0.1.15 (2026-10-27)

- Paste last dictation works every time: the paste now lands the moment you let go of your shortcut. Before, murmur pasted while you were still holding the shortcut's Ctrl, Alt, Shift, or Cmd key, so the app saw a different shortcut and nothing appeared unless you let go very fast.

## 0.1.14 (2026-10-25)

- Safer connections: murmur now refuses a set of stolen security certificates (issued through eMudhra) that browsers already block, so no one who can watch your network can use one to pose as your provider and read a dictation or your key on its way out. It comes with a newer Electron, the engine murmur runs on, which also fixes 2 rare ways a request could fail.

## 0.1.13 (2026-10-24)

- The murmur Pro mark: a small gold pill that says PRO. Filled means Pro is yours, and it sits after the murmur wordmark at the top of the window, beside murmur Pro in the settings rail, and on the Profiles row; outlined means Pro adds something there. Founding members wear the same mark, and their Pro section says Founding member.
- Painted in each day: the first time each day the window opens, the mark at the top lifts, 3 or 4 brush strokes paint its gold in from different angles, and it settles back with the strokes left on it as that day's badge, different every day. Press the mark to watch it again, or switch off Paint the mark each day under Settings, murmur Pro. With reduce motion on, it shows the finished brushwork, still.
- Activate or Reactivate Pro and every mark fills with gold and glows, one after another from the top of the window down. Home says thank you, once.
- 30 days after you install murmur, Home shows one quiet line with the time murmur has given you back and a See Pro button. No thanks, or buying Pro, dismisses it for good.
- The microphone follows your computer's default input: after a mic is unplugged, after the computer or its display wakes, after you dock or undock. Before, murmur could stay on the wrong input after sleep and hear nothing until you restarted it. To keep murmur on one mic whenever it is plugged in, pick it under Settings, Dictation, Microphone, which also shows the mic in use right now.
- Zoom the settings window: Cmd + and Cmd - on a Mac (Ctrl + and Ctrl - on Windows) step from 80 to 300 percent, and Cmd 0 goes back to actual size. The pill keeps its size, text and brush marks redraw sharp, and murmur remembers your zoom.

## 0.1.12 (2026-10-20)

- Works on work networks that inspect secure traffic (Zscaler, Netskope, and the like): murmur now sends every request the way your browser does, trusting the certificates your computer trusts and following its proxy settings. Before, dictation could fail on these networks even while your browser worked fine.
- When the connection test cannot reach your provider, it now says why, for example network error (net::ERR_CERT_AUTHORITY_INVALID), and the log names the same reason for a failed dictation.

## 0.1.11 (2026-10-19)

- Apply corrections: say something wrong and then fix it (send it Tuesday, oh wait, I mean Wednesday) and murmur types only the fix. Turn it on in Settings, Dictation, right under Smart lists; it works at Full formatting with a cleanup model. A word like actually or I mean stays when it is not taking anything back, and if the cleanup ever goes wrong, your words are typed as you said them. Off, the default, keeps every word, slip-ups included.

## 0.1.10 (2026-10-10)

- A painting a day: the wrap-up tab sets out a painting each day, one of fourteen subjects (bamboo, a lotus pond, a waterfall, a breaking wave, snowfall, and more), and every take adds its next brush stroke. It is sized to your typical day, finishes with murmur's seal in the color of your belt and the light of the hours you painted it in (a rising sun, a pale sun, a setting sun, or a crescent moon and stars), keeps growing with every take after, grows richer with your belt, keeps the days before in a strip you can open, and saves as a portrait card to post; Save the week strings the last seven days into one long scroll.
- The big titles on the share cards (the belt card, the painting card, and the week scroll) now draw in the narrow cut of murmur's display face, as they were designed, and so does the website poster's wordmark in Chrome, Edge, and Firefox.

## 0.1.9 (2026-10-08)

- Ink waveforms: four new brush styles for the pill (ink dabs, flecks, rings, and one long ribbon), each earned at a belt. Settings, Look, Waveform now shows every style as a live preview of the pill moving to a made-up voice, so you can pick one by watching it.
- A new icon: an open brush loop with an amber dot inside, on the app, in the menu bar, and on the website.
- The Journey, painted: your belt as painted fabric with tape for each stripe, the road from white belt to red painted as far as you have come, the words and days still needed for your next rank (only what is new since you last looked draws itself in), and achievements as ink stamps. Point at a mark on the road, or at the level, to see what it takes.
- Promotions you can see: a new belt gets a short ceremony the next time you open the journey tab, a new stripe drops its tape onto your belt, and Share card paints a card from your last 30 days to save and post.
- Note receipts: after a note lands, a notification says where it went, and clicking it opens the note. Open last note sits in the menu bar menu, and Home shows your last note.
- Home draws today's time back as one gold stroke against a typical day, and wrap-up paints your day as a small painting, one stroke per dictation, with Save card.
- Analytics in ink: the last 14 days as brush dabs and the activity wall as blots of paint, and the wall keeps the period you picked.
- Every tab has its own title, an empty tab says how to fill it with your real hotkey, and the bar with the tabs stays at the top while you scroll.
- Deleting asks first: Clear all and a new discard all for recordings waiting to retry both name how many will go before anything is deleted, with keep them selected and the delete button in red.
- A long wait for your words keeps the pill shimmering, so it never looks frozen.
- If one of murmur's helper processes is ever stopped, the pill and the window rebuild themselves.
- Safer by design: murmur's windows load only murmur's own pages, and on Windows, code planted beside murmur can no longer run as murmur.

## 0.1.8 (2026-09-27)

- Time back: the home tab shows how many minutes dictating saved you today compared with typing, with this month and lifetime beneath, and the wrap-up and analytics carry the same number. It uses your typing speed, 40 words a minute unless you set your own in the recap settings.
- A nod as the minutes add up: a notification each time today's time back passes another half hour (Milestone alerts turns it off), the daily recap adds your number, and the menu bar icon's tooltip shows it.
- Overlay look: keep the full pill, pick a compact one, or go bare with just the waveform floating over your work.
- A dictation that fails to transcribe now waits on the home tab with a retry button instead of sitting in a folder. Fix the cause (a missing key, a dropped connection), click retry, and the words land in your log and on your clipboard, ready for paste-last. A note files into your notes folder at the time you spoke it.
- Settings, reorganized: a sidebar of sections with a search box, one list for all your API keys, and the setup checklist folds away once everything works.
- One Mac download for every Mac: murmur now runs on Intel Macs as well as Apple silicon, from the same download, on macOS 13 or later.
- Safer by design: other programs can no longer start murmur in developer modes that would borrow its microphone, accessibility, and input permissions.
- Download links that never go stale: murmur-mac.dmg and murmur-windows.exe on the latest release always serve the newest version.
- Fixed: applying a provider profile that brings back a saved key shows the key right away.

## 0.1.7 (2026-09-24)

- Brain dump: a second hotkey sends what you say to a notes file instead of your cursor. Pick any folder once (an Obsidian vault works as is) and each day's notes land in one inbox file under a time heading, formatted like any dictation. If the folder is ever unreachable, the note saves to murmur's own data folder, so nothing is lost.
- Your notes sort themselves, if you want: tasks copy to todo.md and ideas to ideas.md, each with a link back to the note, and your words are never reworded. A sentence holding several items files one line per item, and a spoken list lands as a lead line ("I need to buy:") with the items as checkboxes under it. Headings can name what each note was about.
- Duplicates and finished items wait for you: say something already on your list, or report a task done, and murmur holds it with your earlier line quoted, offering File it anyway, Tick it, or Skip. It never edits your lists on its own.
- Optional task reminders: desktop notifications at times you choose that say what is still open, with a click to open the list.
- Sort on a decision model (TypeSafe) if you like: it can only ever pick a label, answers in about a tenth of a second, and a line it is unsure of stays in your inbox. The log shows how sure it was of every line, never your words.
- Transform: select text in any app, hold the transform hotkey, and say what to do ("turn this into a list with action steps"). The result replaces the selection, the original is one paste-last away, and your clipboard comes back afterward. Text inside the selection is never treated as instructions, and a selection over 8,000 characters is not sent at all while your spoken words are kept.
- The first press after waking your computer works: if the microphone comes back silent, that press rebuilds capture while you talk and keeps your words.
- Fixed: a list's heading line is no longer filed as a task of its own, and paste-last notes in the log what it pasted and from where, never the text.

## 0.1.6 (2026-09-17)

- Smart lists: flip one switch and spoken sequences ("first..., then...") come out as numbered lists, item runs become bullets, and "bullet point" works as a spoken command. Off by default, and off means dictation behaves exactly as before.
- Mix providers: speech and cleanup can run on different services, each with its own key. Presets for Groq, OpenAI, and Mistral, plus local servers; DeepSeek, Cerebras, and OpenRouter for cleanup.
- Real costs up front: an estimated price per 1,000 words at your own speaking pace, each provider's billing quirks spelled out (Groq's free tier bills nothing), and rates from a catalog that is re-verified weekly and can refresh itself at launch.
- Every provider keeps its own key: saving one files it under the provider you are on, switching brings the right key along automatically, and each saved key lists in setup with its own remove. A green "connected" earned against one provider no longer vouches for another, and switching to a provider without a key walks you straight to the field that needs one.
- Paste your last dictation again with its own shortcut, customizable in settings.
- Pro can be deactivated to preview the free experience and reactivated in one click; your key stays parked on your machine, and Forget key removes it entirely for handoffs.
- Diagnostics you can trust: a local activity log names what happened to every dictation without ever containing your words or keys, Save report writes one readable file, and nothing sends itself anywhere.
- The microphone heals itself: when audio software reconfigures your mic underneath murmur, the next dictation detects the dead stream and rebuilds capture on the spot.
- Fixed: the tray click brings the window to the front instead of opening it buried; pasting no longer races slow apps, and your old clipboard returns only after the paste truly lands; a formed list keeps every item you spoke.

## 0.1.5 (2026-09-10)

- The microphone survives sleep. After waking your computer, dictation works again on its own: murmur watches its capture stream and rebuilds it whenever it dies, retrying until the mic answers. A dictation in progress when the mic dies keeps everything captured before the outage.

## 0.1.4 (2026-09-09)

- The onboarding wizard shows your new hotkey the moment you capture it.

## 0.1.3 (2026-09-09)

- A malformed entry in the stored settings file could crash the settings page into a blank window. Malformed dictionary, expansion, and profile entries are now dropped on load while the rest of the file survives.

## 0.1.2 (2026-09-09)

- Every window failure path writes to the log at the data folder's logs/murmur.log, and MURMUR_DEBUG=1 opens devtools beside the settings window. No behavior changes otherwise.

## 0.1.1 (2026-09-09)

- The first Pro release: license keys verified offline, founders window open.
- Windows tray icon no longer ghosts on light taskbars and follows theme changes live.
- Windows uses software rendering, sidestepping GPU drivers that left the window blank.
- Dictation no longer overwrites your clipboard: everything you copied, screenshots included, is restored after the paste.
- Fabricated trailing fillers from the speech engine are cleaned up, and the polish layer never introduces punctuation you did not dictate.

## 0.1.0 (2026-09-08)

- The first public release: push-to-talk dictation for Windows and macOS. Hold a hotkey, speak, release; your words land at the cursor in whatever app you are using. Bring your own key (Groq by default, any OpenAI-compatible endpoint works), keep your audio and transcripts between you and your provider, and earn your way up a Brazilian Jiu-Jitsu belt ladder while you dictate.
