# murmur settings, explained

Everything the settings window can do. For provider setup (base URL, keys, model ids per provider) see [connecting a provider](./providers.md).

## How do I get between the tabs?

The bar at the top of the window (the murmur wordmark with your belt, then home, analytics, wrap-up, journey, and settings) stays put while you scroll, so any tab is one click away from anywhere on a long page. The tab you are on has a short gold brush stroke under its name.

## What is the home view?

The window opens on Home. A sidebar on the left has a search box, the parts of the page, each day of your history with its count, and Hide words. Beside it, top to bottom: the title with a what's new line, any takes waiting to retry in a card marked with a red dot, your time back for today beside your last note, then **your dictations**, a day at a time, newest first, with the time, word count, and words-per-minute of each take. It updates live as you dictate. Each entry has a copy icon at its right edge, so a dictation that landed in the wrong window is one click from your clipboard. Once you have dictated at all, a card shows your time back for today (the minutes you did not spend typing, explained under "How does murmur calculate time earned back?") with this month and lifetime beneath it. A gold brush stroke under the number shows today against your typical day: the stroke is today, a dotted line carries on for the rest of a typical day, and a day past typical fills the width. The line under it says it in words, for example "63% of your typical day (41 min)", or "More than double your typical day" on a big one. Your typical day is the middle value (the median) of your time back across the days you dictated in the four weeks before today, so one huge day or one quiet day barely moves it. It needs three days with dictation in those four weeks, not counting today; until then the card says so and draws no stroke. Under the your dictations label, 1 line says how many are showing and how long they are kept, with a link to Settings, History. A red ✗ next to the settings tab means setup needs attention.

## How do I find an old dictation?

On Home, use the sidebar (added November 2026).

- **Search.** Type in **Search dictations** at the top of the sidebar, or press Cmd+F (Ctrl+F on Windows). Every day is filtered as you type, the days with a match open, and a line says how many dictations match. A take matches when it holds every word you typed, in what landed or in what was heard. To clear it, click **Clear search** beside the count, or press Escape while you are in the search box. While **Hide words** is on, search is off: Cmd+F (Ctrl+F on Windows) takes you to the Hide words switch instead, and the line that says why lights up for a moment.
- **Jump to a day.** The sidebar lists your 7 newest days that have dictations (today and yesterday by name), each with its number of dictations, then **Older days**. Click a day and the page scrolls to it and opens it. As you scroll, the sidebar marks the day you are looking at in gold, and that day's header in the list turns gold with it, so the gold follows you from date to date. Clicking a date's own header in the list moves the gold to it too. At the top of the page the gold header is Today's, once you have dictated today.
- **Fold a day.** Each day has a header with its number of dictations and words. Click it (or press Enter or Space on it) to fold or open that day. Today and Yesterday start open, and older days start folded.
- **Hide the sidebar.** Click the button beside the search box, or press Cmd+\\ (Ctrl+\\ on Windows). murmur remembers the choice. A **Show sidebar** button sits beside the Home title while it is hidden. In a narrow window the sidebar tucks itself away, and the same button brings it back. The window stops getting smaller at 480 by 400, the smallest size where every page still fits. Zoomed in, that smallest size grows by the same amount. While the sidebar is hidden, the Hide words switch sits beside the Home title, and a search you left on stays on until you clear it.

Search is off while Hide words is on, so a search can never show hidden words; the sidebar says so. Home shows your newest 500 dictations, so a search covers those. A take whose words are not kept (under Don't keep, after a quit) has nothing to match.

## How is the settings tab organized, and how do I find a setting?

A rail on the left lists every section in three groups. Essentials: Provider and keys, Dictation, Shortcuts, Dictionary. Features: Notes, Transform, Time back and recap. App: History, Look, System, murmur Pro. Click a section to scroll to it; the rail marks the section you are reading as you scroll, and a red dot beside a section means a setup check inside it needs you.

Inside a section, settings that belong together sit in a group: a small heading, then the rows inset in a darker well (regrouped November 2026). Dictation has Hotkey, Microphone, Formatting, Where words land, and Try it. System has General, macOS permissions, and Help. Notes has Capture, Sorting, Alerts, and File layout once a notes folder is set; until then it shows only the note chord and the notes folder. The short sections (Transform, Time back and recap, History, Look, murmur Pro) are 1 well with no group headings. The formatting choice (Off, Light, Full) is the Level row in the Formatting group, and Smart lists and Apply corrections under it dim and say needs Full formatting until Level is Full.

The search field at the top of the rail finds any setting by its name, its description, or a common word for it (type shortcut and Hotkey comes up, type log and Diagnostics does). Matches replace the section list while you type. Click one, or press Enter for the first (the arrow keys move between them), and murmur scrolls to that setting and highlights it, opening the File layout fold if the setting lives inside it. Esc clears the search.

Settings most people never touch sit in a group that folds from its heading and says what it holds while closed: File layout under Notes. The speech base URL sits in the Speech group, and price refresh and the Groq defaults sit in Cost and defaults, both under Provider and keys. On and off settings are switches; short choices like Hold to talk or Tap to start, tap to stop show every option as a button in a row, all the same width, and the one picked has a gold edge and a check mark.

## Where are all of murmur's keyboard shortcuts?

Under Settings, Shortcuts (added November 2026). It lists every key combo murmur listens for in 1 place, in 2 groups.

**yours to set** has the 5 shortcuts you choose: Dictation (your main hotkey), Paste last dictation, Note, Transform, and Fix a word. Click a combo and press a new one to change it; Clear removes it, and Reset puts the dictation shortcut back to its default. Each is the same setting its own section shows (Dictation, Notes, Transform, Dictionary), so a change in either place shows in both, and the also under link on each row jumps to it there. The link runs both ways: each shortcut's row in its own section has an also under Shortcuts link that jumps back to the full list. If murmur turns a combo down, the row says why: a single letter would fire while typing, a combo that contains your dictation hotkey would start a recording, and 2 shortcuts cannot share a combo. A saved shortcut that has stopped listening says so on its row. A Transform or Fix a word shortcut that the app in front also uses (Ctrl with a letter, for one) gets a warning on its row that says what the key does there, and it still works; see [Which keys to avoid](#how-do-i-fix-a-word-murmur-keeps-getting-wrong).

**built in** lists the keys you cannot change: tapping the dictation or note shortcut twice for hands-free (when Double-tap for hands-free is on), Esc to cancel a hands-free take, and the zoom keys (Cmd +, Cmd −, Cmd 0 on a Mac; Ctrl on Windows).

Searching shortcut, hotkey, or chord in Settings lists all 5 of your shortcuts.

## How long is my history kept, and where?

History lives only on your machine, in murmur's local data folder. **Keep history for**, in Settings, under History, sets how long. Home says the current rule in 1 line under the your dictations label, with a link there:

- **30 days, 90 days, a year, or forever.** Entries older than that are removed.
- **24 hours.** The words of a take go after 24 hours, checked every 15 minutes while murmur runs. The numbers stay, so your stats, belts, and paintings keep counting.
- **Don't keep.** No words are saved to disk, only the numbers. This session's takes stay in memory on the home tab, so you can copy one or paste the last one, and their words are gone when you quit murmur, leaving the numbers on each row. A take that reached neither an app nor your clipboard, such as one a locked mic stopped on its own, keeps its recording on the waiting list, so Retry can bring its words back after a quit. That recording goes after 24 hours, the next time murmur runs, or sooner once paste last puts the words in an app. A take left on your clipboard because the paste keystroke failed is not held. Notes are different: they are your own files, so they still land in your notes folder.

Changing this tells you what it will remove first, whichever way you move it. Going to a day limit removes older entries with their numbers, so your totals drop. A take with no words says so on its row, and what you said and report are not available for it. Under 24 hours and Don't keep, a recording waiting to retry goes after 24 hours, the next time murmur runs, since until then it is the only copy of a take that failed. A recording held for a take that reached no app goes the same way, whatever you change this to. Choosing a day limit removes recordings older than it, after asking. At most 20 recordings wait at once, and the oldest go first, except that a held recording whose words are still on the home tab goes before them.

**Clear all** asks first, in place, with the count of everything in your history (for example, Clear all 1,204 entries from your history?), because it cannot be undone: your stats, time back, and belt progress are counted from your history and start over. **keep them** is selected, so Enter or Escape leaves it as it was; click the red **clear** button to empty it. Note files stay in your notes folder, and recordings waiting to retry are not touched. Nothing about your history is ever uploaded anywhere.

## Is my history encrypted?

Yes, by default. The words in your history are encrypted on disk with a key your system's secure storage holds: the Keychain on Mac, and your account's protected storage on Windows. **Encrypt saved words**, beside **Keep history for** in Settings, under History, turns it off and on, and murmur changes the whole file right then.

- **It protects the file, not your screen.** A copied history file or folder cannot be read elsewhere. On a Mac, another program has to ask the Keychain first. On Windows, a program already running as you can still reach the key, so there this guards copies more than programs. Your words still show on the home tab, so turning this on does not hide them while you share your screen or film. [Hide words](#how-do-i-hide-my-words-while-i-share-my-screen-or-film) does that.
- **Your notes stay plain files.** They are your own, so they stay readable in any app. Recordings waiting to retry and your settings are not encrypted either, and the numbers in your history stay readable so your stats, belts, and paintings always work.
- **A history file or folder copied to another machine cannot be read there.** The key stays in this computer's secure storage. On the other machine you keep the numbers, and the rows say their words cannot be opened. Moving your whole account can bring that storage along, such as Migration Assistant, a Time Machine restore, or a roaming Windows profile, and then your words read as before.
- **If your system loses the key,** such as after a Keychain reset, the same is true here: rows keep their numbers and say their words cannot be opened. Those words stay in the file, so they read again if the key comes back, until Clear all or a 24 hours or Don't keep limit removes them. The line beside the switch counts them.
- **If secure storage is not available,** murmur keeps working, keeps your words as plain text, and says so beside the switch. It encrypts them once it can.
- **Older copies stay as they were.** Backups made before this was on still hold plain text.

## How do I hide my words while I share my screen or film?

Turn on **Hide words**. Your dictated words stop showing in murmur's windows, and it stays on after a restart, so restarting mid-recording reveals nothing. The switch is in 3 places: on the home tab (at the bottom of the sidebar, or beside the Home title while the sidebar is hidden), in Settings under History, and in the tray menu (the menu bar menu on a Mac). All 3 are the same setting. The one exception to hidden words is a text field in murmur itself, such as the settings search or a dictionary entry: dictate into one and your words show there, so keep your cursor in another app.

- **What stays:** the time, word count, pace, and status of every take, and every number, belt, and painting.
- **What is hidden:** your takes on the home and wrap-up tabs, what you said, the last note's first line, and lines held in Notes. The words are left out of the window entirely, so hovering or selecting a row shows nothing. A row says Words hidden.
- **Copy and paste last keep working.** A copy button still copies the words, and your paste last shortcut still pastes them. What you paste shows in that app.
- **Report is off while this is on,** because a report shows your words so you can check them before anything goes. The report button says so. Turn off Hide words to report a take.
- **Try it, the practice box, is off** too, because what you dictate into it would show there.
- **Notifications leave the words out.** A note receipt says where the note went (or that its sort could not finish), and a task reminder says how many tasks are open. Those already delivered are different. On a Mac, turning the switch on removes a waiting receipt or reminder from Notification Center. On Windows, it takes back only one murmur showed since it last started, so one from before a restart stays in Action Center until you clear it.

It does not hide what lands in other apps, so a dictation still types into whatever you are sharing. It changes what shows, and nothing about what is saved: use [Keep history for](#how-long-is-my-history-kept-and-where) and [Encrypt saved words](#is-my-history-encrypted) for that. It sends nothing anywhere.

## What do the icons on a dictation mean?

Each dictation on the home tab has up to 3 small icons on its top line. Point at one, or Tab to it, and its name shows beside it.

- **Copy** (2 sheets, at the right edge) puts that dictation's words on your clipboard. A gold brushed check shows that it did.
- **What you said** (a gold speech bubble) shows only when cleanup changed your words. It opens the words as they were heard.
- **Report** (a flag) opens a short form to tell us what a dictation should have been. Nothing is sent until you send it.

## How do I see what cleanup changed, and get my words back?

Open the home tab. When cleanup changed any of your words, that take shows a gold speech bubble, **what you said**. Click it to see the words as they were heard, with anything removed struck through, then **Copy what you said** to put them on your clipboard. Nothing touches the clipboard until you click. Paste last, your numbers, and your belts stay as they were. Transforms and takes where nothing changed do not offer it.

These are the words your speech provider heard, so if it misheard you, this shows that too.

## What happens on first launch?

A guided wizard walks the whole setup: welcome, provider key with a live connection test, macOS permissions with deep links and live status, hotkey capture, and a test dictation. Each step gates on actually being done, so finishing the wizard means murmur genuinely works. Skip anytime; the settings tab keeps tracking anything unfinished, and Run wizard under Settings, System starts it over whenever you like.

## What do "all set" and the Finish setup card mean?

murmur checks everything it needs to work: your API key saved, the provider connected, the microphone, accessibility, input monitoring (the last three on macOS), and a valid hotkey. When every check passes, setup folds away into a single **all set** badge at the top of the rail. Click the badge to see the checks listed.

When any check fails, a **Finish setup** card opens at the top of the settings column. It lists only what is missing, each with the button that fixes it right beside it: Add key walks you to the key field, Test runs the connection check, Open settings opens the matching macOS permission pane, and Set hotkey walks you to the hotkey. A row of small lamps and a count ("4 of 6 ready") show how far along you are, and a Ready line names what already works. A check that waits on another says so (the connection test runs by itself once a key is saved). Right after launch, while the first connection test is still running, the badge reads checking and the card stays closed. Once the last item passes, the card folds back into the all set badge.

## How do I set my API key?

Under Settings, Provider and keys, Speech, paste your key into the **Key** row and press Save. It is encrypted with your operating system's secure storage, kept only on your machine, and sent only to that provider. Only a masked form (like `gsk_…OC9g`) is ever displayed, marked **in use**. Replace swaps in a new key; Remove deletes it. murmur tests the key on its own after a save, and the **Test** button under it runs the check again; the answer shows under the button. A good result names the provider and your models, for example "Groq answered and offers whisper-large-v3-turbo and openai/gpt-oss-120b", which proves the key and base URL work together and that the provider offers the models you picked. If it says the provider does not list a model, check that model's id.

Each provider keeps its own key. **Saved keys**, further down, lists every key you saved, 1 per provider, with what each is used for right now and its own Replace and Remove. Switching the Speech provider brings that provider's saved key back into use.

## How do I change the hotkey?

Click the hotkey field, then press the combo you want. Two kinds work:

- **Modifiers plus a key**: press them together, like Ctrl+Shift+M or Alt+Space
- **Modifiers alone**: press and release just the modifiers, like Ctrl+Alt. Hold them to talk, release to stop, exactly like the fn key in other dictation tools

Escape cancels capture. **Reset** restores the platform default. Bare letters and digits are refused on purpose: a hotkey of plain `H` would trigger every time you typed the letter. Function keys (F1 to F24) may stand alone.

## How do I paste my last dictation again?

Set a chord under Settings, Dictation, Paste last dictation. Pressing it pastes your newest history entry wherever your cursor is, through the same insertion pipeline as a live dictation: handy when a busy app missed the original paste, or you want the same text somewhere else. The feature is off until you capture a chord, and Clear disarms it again. It is also how you paste words murmur saved without pasting: a hands-free take that stopped on its own or from the tray's Stop hands-free, and a dictation you retried on Home. Those leave your clipboard alone, so the chord is the way to paste them (or click **copy** on the entry in the log on Home).

Two rules keep the chord trustworthy. It needs a regular key (modifiers alone fire by accident), and it must not contain your dictation hotkey's modifiers (holding Ctrl+Alt+V with a Ctrl+Alt dictation hotkey would start a recording before the V lands), so murmur refuses those at capture and says why. murmur listens globally without swallowing keys, so pick a combo your apps ignore: a modifier plus an F-key (Ctrl+F12) is the safest shape. Holding the chord pastes once, the moment you let go of its modifiers (a paste sent while Ctrl is still down reaches the app as Ctrl+Cmd+V, which is not paste). If you are still holding them after 5 seconds, nothing is pasted and the pill says let go of the keys, then try again. It does nothing while a recording or transcription is in flight. With empty history it plays the soft no-speech cue and touches nothing.

## How do I speak a note instead of pasting it?

Set a note chord and a notes folder under Settings, Notes. Holding the note chord records like a dictation, but the words append to a markdown file in that folder (an Obsidian vault works as is) instead of landing at your cursor. The whole feature, including custom file layouts, the never-lost fallback, and what Obsidian sees, is on its own page: [notes](./notes.md).

## How do I rewrite selected text by speaking?

Set a transform chord under Settings, Transform. Select text in any app, hold the chord, and say what to do ("tighten this paragraph"); the result replaces the selection, and paste-last brings the original back. Pick a chord that text boxes do not use: murmur cannot hold the key back, so the app in front gets it too. On a Mac, Ctrl with a letter often moves the cursor or edits text (Ctrl+T swaps the letters beside the cursor), and Cmd with a letter, with or without Shift, is often the app's own shortcut (Cmd+Shift+Z is Redo); on Windows, Ctrl with a letter is a key most apps use, and Ctrl+Shift with a letter often is too (Ctrl+Shift+T reopens a closed tab in Chrome). With such a key, the app can change your selection before murmur reads it. The row warns you when you set one and says what the key does, and you can keep it if it works for you. On a Mac, Ctrl+Alt+Shift+T is a good pick (Alt is the Option key). Shift with a letter types a capital, and Option with a letter on a Mac types a special character, both over your selection; on Windows, Ctrl+Alt with a letter types a character on keyboards with an AltGr key, so use an F-key there instead, like Ctrl+Alt+Shift+F7. What gets sent, the 8,000 character limit, the separate connection, and the Keep originals in history switch are on their own page: [transform](./transform.md).

## What is the difference between hold to talk and toggle?

**Hold to talk**: recording runs while the hotkey is held, stops when released. Best for short, frequent dictations. For a long passage, tap the hotkey twice instead and keep talking without holding it; one more tap stops it (see [How do I dictate hands-free?](#how-do-i-dictate-hands-free)). **Tap to start, tap to stop** (toggle): tap once to start, tap again to stop, every time, for anyone who cannot comfortably hold a key or tap it twice. Rapid accidental double-taps are absorbed.

## How do I dictate hands-free?

Tap the dictation hotkey twice, quickly, and keep talking. murmur holds the mic open until you tap the hotkey once more, then your words land at the cursor as usual.

- **Starting**: a tap is a press shorter than 300 ms, and the second tap has to come within 400 ms of letting go of the first. Recording starts on the very first press, so nothing you say is lost while murmur works out whether you are holding or tapping. A press held longer is ordinary hold to talk, exactly as before.
- **Stopping**: one tap of the hotkey ends the take, and the words go through the normal pipeline: pasted at your cursor, or left on the clipboard in Copy only mode. For half a second after the lock murmur ignores the hotkey, so a fumbled third tap cannot end the take early.
- **Cancelling a take**: press Escape on its own. Nothing is uploaded and nothing goes to history; the pill ends with a dry grey brush scrape. The audio is kept on Home under waiting to retry, in case the Escape was meant for the app in front, and a notification says so; press **retry** to get the words, or **discard** to delete it. A take with no speech in it is not kept, and if the audio could not be kept the notification says so. For the split second it takes to save, a press of the hotkey does nothing. Escape still reaches the app in front, as every key does. With a modifier key held it is a different shortcut (Cmd+Option+Escape is Force Quit on the Mac, Ctrl+Escape opens Start on Windows), so the take keeps going.
- **What the pill shows**: the pill's own edge closes into a loop in one amber brush stroke, and the timer shows how long the mic has been open (0:42). The loop starts at full strength, holds for 1 second, then fades over 3 seconds to a fainter ring that stays for the rest of the take. A faint ring still means murmur is holding the mic open. In the last minute before the 12 minute limit, the loop dries from amber to gold and stays at the same faint level. With sound cues on, 2 light ticks on one high note (tap tap, an echo of your double-tap) confirm the lock. With reduced motion on, the loop is drawn whole and still, and the fade still happens, since it only changes how strong the loop is and nothing moves. Holding the hotkey looks exactly as it always has.
- **How faint should the loop get?** Settings, Dictation, **Loop once it settles**, right under Double-tap for hands-free. Drag the slider from 10% to 100% in steps of 5; the default is 20%. The small pill above the slider is your own pill while it records (your overlay look, waveform, and color, with the red dot and a timer) and shows the loop at the level you pick, following the slider as you drag. A take that is already locked changes to match as soon as you let go of the slider. 100% means the loop never fades. 10% is the lowest it goes, so a locked take never looks like a plain hold. The slider is dimmed while the Double-tap switch is off, and it shows only under Hold to talk.
- **Your screen stays awake** while a take is locked, since you are not touching the keyboard or mouse. It goes back to normal the moment the take ends.
- **The tray menu** shows Stop hands-free and Discard while a take is locked. Discard throws the take away for good: nothing is uploaded, kept, or added to history. Stop hands-free saves the words to history without pasting, because clicking the tray can move focus away from the app you were in. Your clipboard is left alone, so Cmd+V (Ctrl+V on Windows) still pastes whatever you copied; press your paste-last chord to paste the words (see [How do I paste my last dictation again?](#how-do-i-paste-my-last-dictation-again)).
- **It stops on its own** after 2 minutes of quiet, when your screen locks, or at 12 minutes, and saves the words without pasting; see [Why did murmur stop my hands-free take?](#why-did-murmur-stop-my-hands-free-take).
- **Notes**: the note chord works the same way, so a long brain dump is one double-tap away. The note files to your inbox and sorts like any other note. **Transform** stays hold only: it reads your selection when the take ends, and a long take could rewrite the wrong text.
- **Modifier-only hotkeys** (a hotkey that is just Ctrl, say) count a tap only when no other key joins it, and the lock and the stop both wait for that clean release. A press joined by another key, like Ctrl+C after a Ctrl tap, is never a tap, a lock, or a stop, so a shortcut can never lock the mic or end a take halfway through.

Prefer hold to talk exactly as it was? Switch off Settings, Dictation, Double-tap for hands-free. The switch is on by default and shows under Hold to talk; Tap to start, tap to stop is unchanged by it.

## Why did murmur stop my hands-free take?

So a mic is never left open by accident, a locked take stops on its own in 3 cases:

- **2 minutes of quiet**: less than 200 ms of speech in the last 2 minutes, so a cough or a key click does not keep the mic open. Sound counts as speech when it reaches the loudness threshold of the speech check that keeps a silent take from being sent.
- **Your screen locked.**
- **12 minutes**, the longest take. murmur uploads 16 kHz mono audio, 32 KB a second, so 12 minutes is about 23 MB, under the 25 MB Groq accepts for an uploaded file (console.groq.com/docs/speech-to-text, checked 2026-10-30).

These takes are transcribed and saved to history, never pasted, because the app in front may have changed while you talked. Your clipboard is left alone: Cmd+V (Ctrl+V on Windows) still pastes whatever you copied before. A notification says why the take stopped and where the words went, and names your paste-last chord (the one under Settings, Dictation, Paste last dictation) so one press pastes them; if you have not set a chord, or the one you set is disarmed (it clashes with another hotkey, and Settings says so beside it), it points you to your history on Home instead. A note is filed as usual. If the transcription fails, the notification says the take is waiting under Retry on Home; if the take could not be saved at all, the notification says that too.

If your computer sleeps, shuts down, or murmur quits (an update restart included) during a locked take, there is no time or network to transcribe it. The take stops, its audio goes on the Retry list on Home, and a notification says so; press Retry when you are back. Nothing is transcribed or copied later on its own, and murmur never installs a downloaded update while a take is locked. On Windows a shutdown does not wait for murmur, so that save is best effort.

## How do I choose which microphone murmur uses?

Settings, Dictation, Microphone. **Mac default** (on Windows, **Windows default**) follows your computer's default input, also after a mic is unplugged or the computer wakes. Picking a mic by name keeps murmur on it whenever it is plugged in; while it is unplugged the default stands in. The row shows the mic in use right now, and murmur only ever switches between dictations. Details: [microphone](./microphone.md).

## What do the insert modes do?

**Paste at cursor** places the finished text wherever your cursor is, then restores whatever your clipboard held before about a second and a half after the paste lands, giving even a busy target app time to read it (an image or file on the clipboard is never destroyed, and anything you copy mid-dictation wins). **Copy only** skips the paste and leaves the text on the clipboard for you to place manually. If pasting ever fails (a revoked permission, an unusual app), murmur falls back to copy so the dictation is never lost.

## What do the formatting levels mean?

- **Off**: the raw transcript, untouched
- **Light**: filler words removed, sentences capitalized
- **Full**: everything in light, plus spoken punctuation commands ("period", "comma", "new line", "new paragraph"), self-corrections ("scratch that", and with Apply corrections on, spoken fixes like "oh wait, I mean Wednesday"), number style, closing punctuation, and the AI cleanup pass through your configured cleanup model

The cleanup pass fails open: if the model is slow, wrong, or chatty, murmur inserts the deterministically formatted text instead. A dictation is never lost or delayed indefinitely because of the cleanup model.

## What is Smart lists, and how do I dictate a list?

Smart lists turns spoken structure into real structure. It is off by default (dictation behaves exactly as it always has) and lives in Settings, Dictation, Smart lists. With it on and formatting at Full, murmur formats lists two ways:

- **Automatically.** Speak a sequence ("first I want to email the team, then update the deck, then send it to the client") and it becomes a numbered list, one step per line. Run through items ("I need to pack socks, shirts, shoes, pants") and it becomes a bulleted list, one item per line. Ordinary prose stays prose; the cleanup model is instructed never to force a list onto normal sentences.
- **By command.** Say "bullet point", "next item", or "next bullet" to start a dash line yourself, the same way "period" and "new line" work today. Commands are deterministic: they work even when the cleanup model is unreachable.

Lists use plain text markers ("- " and "1. "), so they paste correctly everywhere, and markdown apps render them as lists. Automatic list recognition needs the cleanup pass (Full formatting and a working cleanup model); the spoken commands only need Full formatting. Verified against format-spec version 1 (2026-09-13).

## How do I make murmur fix my spoken slip-ups?

Turn on Apply corrections in Settings, Dictation. With it on and formatting at Full, when you say something wrong and then fix it, only the fix is typed:

- "Send the invoice to Mark on Tuesday. Oh wait, actually what I mean is Wednesday." types "Send the invoice to Mark on Wednesday."
- "The budget is fifteen thousand, sorry, fifty thousand for the quarter." types "The budget is fifty thousand for the quarter."
- "I think we should, we should ship on Friday." types "I think we should ship on Friday."
- "The printer is on the second floor, on the third floor by the kitchen." types "The printer is on the third floor by the kitchen."
- "I was thinking we could paint the hallway, you know what, never mind, let's replace the carpet first." types "Let's replace the carpet first."

It is off by default, and off means dictation behaves exactly as it always has: your slip-ups stay in the text.

**What counts as a correction?** 3 shapes, and murmur reads the whole take before deciding:

- A fix with a cue word that takes back something you just said: oh wait, wait, actually, I mean, sorry, no, rather, make that, what I meant was, let me rephrase that. The fix can come in the same sentence or the next one.
- A restatement with no cue word, where you say a phrase and then say it again a better way. The later version stays.
- An abandoned start, where you begin a thought and drop it: forget that, never mind, you know what, hold on, start over, or just trailing off. The dropped thought goes, and what you said next stays. A reversal counts too: say one thing, then the opposite, and only the last one is typed.

Words you stumbled into repeating go as well.

**Will it remove "actually" or "I mean" when I mean them?** No. When nothing is being taken back, the cue word is part of what you said and stays: "Actually, the tests are passing now" and "I mean, it works, but it could be faster" type exactly as spoken. The same goes for "Never mind the rain, the game is still on."

**Can it lose words?** Rarely, so read back anything that matters. The cleanup pass still fails open: when the model's answer does not look like a correction, murmur types your formatted words instead. A cut deeper than ordinary cleanup is accepted only when your speech shows it: every typed word was spoken, in the order you spoke it, the take still ends on your last word, and each cut part ends in a cue word or is said again right after. murmur also refuses an answer that kept only what you said before you changed your mind. These checks catch most bad answers, not all of them: they read words, not meaning, so a model can still drop a fact in ordinary cleanup.

**Does the cleanup model matter?** Yes. Catching a restatement with no cue word takes judgment, and models differ. On murmur's scored test set of made-up messy speech, some cleanup models catch far more than others. See [providers](providers.md) if you want to try a different one.

Corrections need the cleanup pass (Full formatting and a working cleanup model). Saying "scratch that" deletes the current sentence at Full formatting with or without this switch.

## What does the analytics tab show, and how is the cost estimated?

The analytics tab shows your dictation in numbers: minutes, words, sessions, time back, and an estimated cost for this month, the last fourteen days as brush dabs (each as tall as that day's words, today in gold, a day without dictation a faint speck), and lifetime totals. Time back is the minutes you did not spend typing, computed as described under "How does murmur calculate time earned back?" below. The cost figure is an estimate computed locally from your usage at published provider rates (from the provider catalog, `shared/provider-catalog.json`, each rate carrying its own verified-on date): audio time at the speech model's hourly rate, honoring Groq's 10-second minimum per request, plus an approximation of the cleanup model's token usage. Your provider bills you directly; murmur never sees your billing, and no numbers leave your machine. At typical usage, expect the estimate to read in cents, not dollars: that is the point of BYOK.

## How does the custom dictionary work?

The dictionary fixes words the speech model keeps mishearing, names especially. Add a pair in Settings, Dictionary, Custom words: what it is heard as, and what it should be written as. Matching is whole-word and case-insensitive; output uses exactly the casing you typed, even at the start of a sentence, and even after the AI cleanup pass. Multi-word phrases work, and longer phrases win over shorter ones. The dictionary can only ever change words that were actually spoken: an unrelated dictation is never touched, and dictionary content can never leak into your text on its own.

## How do I import or export my dictionary?

Under the list in Settings, Dictionary, Custom words, **Import…** adds a whole list of words from a file, and **Export…** saves your list to a file. Use them to load a long list of names in 1 step, to keep a copy, or to carry your words to another computer.

- **What a file looks like.** A CSV file (a spreadsheet saved as plain text) with 2 columns: heard as, then written as. Commas, tabs, or semicolons between the columns all work, in a .csv, .tsv, or .txt file, and a column of notes after the first 2 is ignored. A word that holds a comma or semicolon, and a note that holds a comma, tab, or semicolon, needs double quotes around it: without them a line can split in the wrong place, most often when a notes column has a comma on every row. A spreadsheet adds those quotes itself when it saves as CSV, so never type them into a cell (typed quotes come in as part of the word); in a text editor, type them yourself. A word cannot hold a tab. Keep every word and note on 1 line: a cell with a line break inside it is skipped, or can come in as stray words. A first row of common headings (from and to, heard as and written as, word and replacement) is left out, and murmur tells you when it took a first line as a heading. A row with 1 word keeps that word's spelling and casing. JSON works too: a list of `{ "from": "shivon", "to": "Siobhan" }` items. A file can be 1 MB at most, and a word 120 characters. Accented names read right from a file saved as UTF-8, as Unicode text, or in the Western European encoding a Windows spreadsheet uses for CSV; from any other encoding they come out wrong, and you can see that in the words the question shows.
- **The same notes are in the app.** Under the Import… and Export… buttons, **What a file needs, and what can go wrong** opens 6 short lines: the 2 columns, the quotes, 1 line per word, the encodings that read right, the sizes, and that the question shows the first 3 new words and no more, with no undo after an import.
- **Import asks first.** murmur reads the file and says what it would do: how many words it adds, with the first 3 shown as heard and written, which words you already have would change spelling, and how many entries it could not read. Look at the words it shows: if they are headings, or cut in the wrong place, press **cancel** and fix the file. Nothing changes until you press **import**. A word you already have keeps its place and takes the file's spelling; every other word of yours stays as it was. An import stops when the dictionary reaches 2,000 words.
- **Export.** Pick CSV for a spreadsheet, or JSON, in the save window: a file named with .json at the end is JSON, and any other name is CSV. An exported file imports back as the same list, except a word you typed that is longer than 120 characters or holds a tab, which import leaves out. In a CSV, a word that starts with =, +, - or @ is saved with ' in front so a spreadsheet never runs it as a formula, and murmur takes the ' off again on import.
- **It stays on your computer.** murmur reads the file you pick and writes the file you name, and sends neither anywhere. Your words still go to your provider as spelling hints with your takes, as before. With a long list, the words in the take you just said go first, and each take carries about 2,000 characters of hints at most. A list from someone else becomes hints too, so import lists you trust.

## How do I fix a word murmur keeps getting wrong?

Use **Fix a word** (added November 2026). Select the wrong word in any app, press your Fix a word shortcut, and type how it should be written. murmur pastes the right spelling over it and saves the pair to your dictionary, so the word comes out right from then on.

- **Set the shortcut first.** Under Settings, Dictionary, Keep it current, click the box beside Fix a word and press a combo. It is off until you set one. On a Mac, Ctrl+Alt+Shift+W is a good pick (Alt is the Option key, W for word); on Windows, Ctrl+Alt+Shift+F8. If your dictation hotkey is Ctrl+Alt on its own, murmur turns that pick down, since holding it would start a recording first: choose another. It also lists under Settings, Shortcuts.
- **Which keys to avoid.** murmur hears your shortcut but cannot hold the key back, so the app in front gets it too. On a Mac, many Ctrl+letter keys are text keys in most apps (Ctrl+F moves the cursor forward a character, Ctrl+T swaps the letters beside it, Ctrl+D deletes a character), and so are Ctrl+Shift and Ctrl+Option with a few letters. Cmd with a letter is the app's own menu key (Cmd+Z is Undo), and Cmd+Shift with a letter often is too (Cmd+Shift+Z is Redo, Cmd+Shift+H makes a heading in Notes). On Windows, Ctrl with a letter is a key most apps use (find, select all, bold), and many Ctrl+Shift letters are Word or Chrome shortcuts. Option with a letter on a Mac, Shift with a letter, and on Windows Ctrl+Alt with a letter (the AltGr key on many keyboards outside the US) type a character over your selection. With any of these, the app can move the cursor, drop your selection or type over it before murmur reads it, and the pill says select a word first. The row warns you when you set one and says what the key does, from Apple's, Microsoft's and Google's own shortcut lists, and the shortcut still works if you keep it. A key no list names gets no warning, since murmur cannot see every app's shortcuts.
- **What you see.** When you let go of the shortcut's keys, a small panel opens by your pointer with the word you selected and a box to type in, with the word already there and selected. Type the spelling and press Enter. Esc, a click anywhere else, or starting a dictation closes it and changes nothing. murmur gets the panel ready a few seconds after it starts, so it opens at once. It waits for you to let go because it reads your word by pressing copy, and copy pressed while you still hold the shortcut's modifier keys (Cmd, Option, Ctrl, Alt or Shift) is a different shortcut. If you are still holding them after 5 seconds, the pill says let go of the keys, then try again, and nothing opens.
- **What it takes.** A word or a short phrase on 1 line, 80 characters at most. With nothing selected the pill says select a word first, with more than that it says select 1 word or a short phrase, and nothing opens.
- **What gets saved.** The pair, heard as and written as, in Custom words. If the word came from your newest dictation and cleanup had changed it, murmur saves the words the speech model heard, since those are what the dictionary matches. A word you already have takes the new spelling. murmur saves whatever you type, everyday words included, and a dictionary word changes that word in every later take: so check the spelling before you press Enter.
- **If the word does not change.** With Insert set to copy only, or when murmur cannot press paste, the spelling waits on your clipboard and the pill says saved, paste to fix. murmur cannot see whether an app took a paste: in an app that ignores it the pill still says fixed and saved, the pair is saved, and that 1 word is yours to fix by hand.
- **If the word is no longer selected.** Before it pastes, murmur presses copy once more to check that the word you picked is still what is selected. If it is not (you typed while the panel was opening, or the selection moved), nothing is pasted, the spelling waits on your clipboard, the pair is still saved, and the pill says not selected, saved, paste to fix. Select the word and paste.
- **It stays on your computer.** murmur reads the selection the way Transform does, by pressing copy for you: once when you press the shortcut, and once more just before it pastes. It puts your clipboard back after each copy. Nothing is sent anywhere. Your dictionary words still go to your providers as spelling hints with your takes, as before.

On Windows the panel takes the keyboard as any window does. If it cannot, the pill says could not open the fix box; and if the fix lands beside the word, tell us through Report a problem.

## Can murmur learn the words I keep correcting?

Yes, on a Mac, with **Learn from my fixes** (added November 2026). It is off until you turn it on, under Settings, Dictionary, Keep it current. With it on, murmur notices when you fix a word it typed, and when it sees you make the same fix in 2 takes it suggests the pair. Nothing joins your dictionary until you press Add.

- **What it looks at.** After murmur types a take, it looks at the active text box in the app in front, normally the box it just typed into, and no other, about once a second for up to 1 minute. It stops sooner when you click into another box or app (it reads the box 1 last time as you leave), or when the text around murmur's words changes. Once most of murmur's words are gone, because you sent the message or cleared the box, it stops for good and never reads what you type next. It reads through the Accessibility permission murmur already holds for pasting, the one screen readers use, so it asks for nothing new.
- **What it never does.** It never reads a box your Mac marks as a password. It never follows a take that was only copied or saved, only one that was pasted. It does not record your keys. It never adds a word by itself. And it sends nothing anywhere: the looking and the counting both happen on your computer.
- **What it keeps.** From the box, murmur takes no text at all except changes: where 1 to 3 of its own words are gone and 1 to 3 words stand in their place, it takes those few words (40 characters a side at most, about as long as the words they replaced, and never a changed number). The words that stayed, anything you added without replacing a word of murmur's, and everything before, after and between never leave the small helper that reads the box, and are gone when it stops. murmur checks whether each change is a spelling and forgets the ones that are not. What it keeps is the fix: the pair of words, and how many takes showed it. Those wait in a file on your computer that follows your history settings: sealed when Encrypt saved words is on, forgotten on the Keep history for schedule, emptied by Clear all, and deleted when you turn Learn from my fixes off. With Keep history for set to keep no text, murmur keeps no fixes, so it has nothing to suggest.
- **What counts as a fix.** A name or term of 1 to 3 words changed to another of 1 to 3 words, while at least 3 words and most of the take stay as they were, where the new spelling shows it is a name or a term: a capital letter in the middle of a sentence or inside the word, a digit, or a mark inside it (Siobhan, GitHub, GPT-4, node.js), or a name written small on purpose (Burma for murmur). Words you add or delete, a different word altogether (meeting for lunch), a plain lowercase word in place of another, a changed number, a day or a month (Tuesday for Thursday), everyday words (their for there), and a word at the very start of a sentence are not suggested: a dictionary rule changes that word in every later take. murmur judges this from the letters, so 2 names that look alike can still reach you as a suggestion, which is why it asks and never adds.
- **Suggestions.** A fix seen in 2 takes shows under Suggested words with Add and Not this, and murmur sends 1 quiet notification, which never holds the words themselves. Add puts the pair in Custom words, and from then on murmur writes that word this way in every take. Not this means murmur stops asking about that pair, for as long as your history setting remembers it. With Hide words on, the suggestions hide their words.
- **Where it cannot see.** Windows, for now. A take of fewer than 4 words. A name murmur got so wrong that the 2 spellings share few letters (eefa for Aoife). An app that changes what was pasted (curly quotes, for one) or does not show its text to accessibility (Google Docs, for one). A small floating window over another app: murmur looks at the app in front, which can be the one behind that window. A box that holds the same sentence twice, or more than 200,000 characters. The last word of a take when you go on typing after it. A plain lowercase word. Most terminals. Text you fix after a minute, or after clicking somewhere else first. For those, use Fix a word.
- **A word about hints.** A pair you add becomes a dictionary word, and dictionary words go to your providers as spelling hints with your takes, so add the suggestions you want there.

## How do text expansions work?

An expansion turns a spoken trigger phrase into a saved snippet: say "insert my email" and your address appears; say "sign off" and your closing lines appear. Add pairs in Settings, Dictionary, Expansions. Triggers match after formatting, so they work naturally mid-sentence and next to punctuation. Snippets insert exactly as written, line breaks and casing included, and a snippet's own content never triggers another expansion. When two triggers could match at the same spot, the longer one wins.

## What are the waveform styles?

How the overlay pill visualizes your voice while recording. Pick one in Settings, Look, Waveform: each style is a tile showing the real pill, moving to a made-up voice (your microphone is never used for the tiles). Click a tile to use it from your next dictation; the one in use is outlined in gold. Locked styles stay in the grid, dimmed, with the belt that earns them. With the keyboard, tab into the grid, move with the arrow keys, and press Enter or Space to pick. The tiles move only while you can see them, and with reduced motion turned on in your system settings each shows a still frame.

- **Bars** is the classic equalizer.
- **Speckle** is a dust field that drifts when quiet and vibrates with your speech.
- **Pulse** sends rings out from the dot as you speak. It arrives with your white belt.

Four more are painted with a brush, and each arrives with a belt:

- **Ink dabs** (white belt) are brush dabs at your voice level. Fresh paint is wet and bright, and it dries to gold as it scrolls away.
- **Ink flecks** (blue belt) are paint flecks that shiver with your voice and fling a drop on a loud syllable.
- **Ink rings** (purple belt) are dry-brush arcs that ripple out from the dot and break up as they travel.
- **Ink ribbon** (brown belt) is one continuous stroke your voice paints, thick when you are loud and thin when you are quiet.

Every ink style follows the same rules: wet paint while you speak, a sheen as it dries while murmur processes (and a softer one every 2 seconds if processing takes a while, so a long wait never looks frozen), flat once your words are inserted, a dry grey scrape when no speech was heard, and plain red with no brushwork for an error. With a custom accent color, the paint is your accent and it dries to a darker shade of it. Ink styles work in every overlay look, pill, compact, and bare. **Preview**, beside Overlay look, plays the whole cycle anytime without dictating: a few seconds of speaking, five seconds of drying (so you see the sheen repeat), then the words landing.

## How do I make the overlay smaller or less intrusive?

Settings, Look, Overlay look. Three looks:

- **Pill** is the classic: the dot, the waveform, and the timer in a rounded box.
- **Compact** is the same pill at about two thirds, for when the box covers what you are reading.
- **Bare** drops the box and the border entirely: just the waveform, with the timer in small type beneath it. Every bar, dot, and ring carries a faint ink edge that hugs it, so the waveform reads over a white page as well as a dark app, and the speckle, pulse, and ink styles fade out toward their edges instead of stopping at a line. It just appears, more instrument than window.

One rule holds in every look: text that has to be read (a hint such as "set a notes folder in settings", an error, no speech) always comes in the full pill, because a sentence with no backing is unreadable over a busy window. In bare, a note or a spoken edit shows its small mode tag but not the gold edge the pill wears, since there is no edge to color. Preview shows the current look without dictating. The overlay never takes focus and clicks pass straight through it in every look, so it can never steal a keystroke from the app you are dictating into.

## How do I make murmur's window text bigger?

Zoom the window. On a Mac, press Cmd + (or Cmd =) to zoom in, Cmd - to zoom out, and Cmd 0 to go back to actual size; the same three live in the View menu while the murmur window is in front. On Windows, press Ctrl +, Ctrl -, and Ctrl 0.

Each press steps through 80, 90, 100, 110, 125, 150, 175, 200, 250, and 300 percent, like a browser. Past 200 percent, less fits in the window at once, so make the window bigger to see more. Only the settings window zooms: the overlay pill keeps its size, so dictation looks the same wherever you zoom. murmur remembers your zoom, so the window opens at the same size after you quit and reopen it. Text, the brush marks, and the painting all redraw at the new size, so nothing turns blurry.

## How do recaps and the wrap-up work?

Turn on Daily recap under Settings, Time back and recap, and pick a time. At that moment (or on the next wake if the machine was asleep, once per day) murmur sends a notification with your day's numbers, ending with your time back once the day has at least a minute of it: "4 sessions, 12 minutes, 1,240 words today. 19 minutes back." Clicking it opens the wrap-up tab, with today's painting at the top (see the next question), then your dictations and words, your time back at your own typing speed, your longest take, and your best pace, and under it every take from the day. Copy summary puts those two lines on your clipboard. The Test button fires a preview notification immediately without using up the day's recap.

## What is the painting on the wrap-up tab?

A painting a day. Each day murmur sets out a painting, and every take you make adds its next brush stroke (a dictation, a note, or a transform; a transform counts its spoken instruction, and only when Keep originals in history is on, as it is unless you turn it off), in the order a painter would make them: the moon before the water, the stalk before its leaves, the far mountains before the near ones. Longer takes paint bolder strokes. The newest stroke paints itself in when you open the tab.

- **Its size** is a typical day for you: as many strokes as the takes you make on a usual day over the last four weeks (from 6 to 36; 6 until you have three days to go by). A typical day finishes it about half the time, so a busy day finishes it and a quiet one leaves it part way.
- **Its subject** is a surprise, one of fourteen: a moon over water, bamboo, a plum branch, mountains, a pine on a cliff, an orchid, a chrysanthemum, a lotus pond, a waterfall, a willow by the water, a boat on the river, a breaking wave, a maple branch, or snowfall (a few quiet ones stop before the largest sizes, and the waterfall needs at least 8 strokes). It is never the same as the painted day before or after, each is laid out differently every day, and it stays unnamed until its third stroke.
- **It grows richer with your belt:** ink washes from blue belt, splatter from purple, a second motif from brown (a faint moon, far hills, or mist), and the heaviest washes and splatter from black; from purple on, each take paints more marks (two at purple, three at brown, four at black). The belt and level a day starts at stay with that day's painting, counted the way your belts are (dictations and notes). Levels add a bird or two.
- **When it finishes,** it gets murmur's seal, stamped in the color of the belt you painted it at (ember before your first belt; the coral belts split in two, like their blocks), so your collection shows how far you have come. Then it gets a line from the day's own numbers, and it keeps growing: every take after that adds to the scene in its own way, on a schedule that keeps it a painting rather than a pile (leaves down the bamboo, then grass at its foot and leaves drifting down; maple leaves falling across the scene; more snow; ripples and reeds on the water), up to 60 more. Your takes shape it: a longer take grows a bigger mark, and a long one (150 words or more) earns a signature mark, such as a young bamboo stalk, a new bloom, a second boat far off, or a pine on a ledge, up to three a day. So no two people's paintings grow alike. A day you stop early keeps the strokes it has.
- **Its light is the hours you painted it in.** When it finishes, the light comes in with the seal, laid under every stroke the way a painter lays the sky first. It goes by the middle hour of the takes that finished it: a rising sun if that hour falls in the morning (5 to 10 am), a pale sun with a thin cloud by day (10 am to 5 pm), a setting sun with a cloud across it in the evening (5 to 9 pm), or a crescent moon and stars at night (9 pm to 5 am). It goes in the open sky the painting leaves. A painting that already has a moon keeps it: at night it gets the stars, by day an afterglow under the moon. murmur keeps one number for this, the middle hour of those takes, never each take's time.
- **Your paintings** from the last few days (up to six from the past four weeks) line up under it. Click one to open it large, with its numbers and its own Save card. They are kept in murmur's data folder (paintings.json) for about 400 days, as small records of each take's word count (plus the belt a painting was started at and, once it finishes, the middle hour of its takes), never your words, so they outlive the history retention setting; Clear all in Settings, under History, clears them along with your history.
- **Save card** saves a portrait image, 1080 by 1350, for posting: the painting as it stands, its name, how far it got, the date, the rank and level it was painted at and its light (for example, white belt, one stripe, level 1, by moonlight), and the murmur wordmark. It is drawn and saved on your machine and sent nowhere.
- **Save the week** (beside your paintings) saves the last seven days as one long image to post; see below.

## How do I save a week of paintings?

On the wrap-up tab, click **Save the week** beside your paintings. It saves the seven days ending today as one long image, 3968 by 864 pixels, like a handscroll unrolled: the week's title (for example, the week of October 3) and its numbers (5 paintings finished from 84 takes and 7,412 words) along the top; the days side by side with the oldest on the left, each painting as it stands (a finished one with its seal and light), with its weekday under it and its name, or how far it got (4 of 8), under that; a day with no takes shows one dry mark and says a day off; and the murmur wordmark. The button shows once those seven days hold two paintings or more. Like the day's card, it is drawn and saved on your machine and sent nowhere.

## What is the time back milestone notification, and how do I turn it off?

Each time today's time back crosses a 30-minute mark (30 minutes, 1 hour, 1 hour 30 minutes, and so on) murmur shows one notification titled time back, reading for example "30 minutes earned back today." Clicking it opens the wrap-up. It is on by default, like belt promotions and achievement unlocks; unlike those it has a switch: Settings, Time back and recap, Milestone alerts.

The nod is decided on the same whole minutes the home card shows, so it arrives on the take where the card first reads 30 min, never a take later. Each mark is celebrated once per day. A take that jumps two marks at once gets one notification for the higher mark, a slow take that pulls the total back under a mark does not earn the mark again on the way back up, and changing your typing speed never re-fires a mark already shown. If a speed edit itself lifts the total past a mark, that mark is not celebrated that day: the nod is for takes, not edits. A new day starts clean. The number is also in the tray: hover the murmur icon and the tooltip reads "murmur · 42 min back today" once the day has any, plain murmur before that.

## How does murmur calculate time earned back?

Time back is the time you did not spend typing. For every dictation, murmur takes the words that landed, works out how long typing them would have taken at your typing speed, and subtracts the time you actually held the key. Those per-take numbers add up into today, this month, and lifetime, shown on the home card, the analytics tab, and the wrap-up.

The formula for one take is `words / typing speed - minutes spoken`. At the default 40 words per minute, a 400-word dictation spoken in two minutes is ten minutes of typing minus two of speaking: eight minutes back.

The typing speed is yours to set: Settings, Time back and recap, Typing speed, anywhere from 10 to 200 words per minute. 40 is a fair average for a working typist; if you know you type at 70, say so and the number gets honest. Nothing is stored per take, so changing the speed restates every day you have on record, past ones included.

Two rules keep the number truthful. A take where you held the key while thinking and said little counts against the day, because murmur cost that time; but a day never shows below zero. Notes dictated with the note chord count exactly like any other dictation. Spoken edits (the transform chord) never count: the original selection murmur keeps for recovery is a safety copy, not words you spoke, so it stays out of every number murmur keeps.

## Which macOS permissions does murmur need, and why?

| Permission | Why murmur needs it |
| --- | --- |
| Microphone | Recording your dictation. Requested automatically on first use |
| Accessibility | Pressing Cmd+V for you, so text lands at your cursor, and Cmd+C for Transform and Fix a word, which read the text you selected. With Learn from my fixes turned on, also reading the active text box in the app in front, normally the box murmur just typed into, for up to 1 minute, to see a word you fix |
| Input monitoring | Hearing the hotkey while other apps are focused. After granting, quit and reopen murmur |

The macOS permissions group under Settings, System shows live status and deep-links each missing one into System Settings; a missing one also appears on the Finish setup card. murmur never uses these for anything beyond the stated purpose; the code is open source and auditable.

## What do the sound cues mean?

Quiet blips confirm what murmur is doing without you looking: a rising two-tone when recording starts, falling when it stops, 2 light ticks on one high note when a hands-free take locks, a soft ding when text lands, a low note for no speech, and a buzz for errors. All synthesized live, no sound files anywhere. Settings, System, Sounds has the switch and a volume slider.

## Does murmur start automatically at login?

Turn on Start at login under Settings, System, and installed builds register with your OS to open in the tray at login. Development builds deliberately skip registering.

## Where do I report a problem?

Under Settings, System, in the help group, next to Diagnostics: **Report a problem…** takes a screenshot of the page you are on and opens a panel where you say what happened, see every detail murmur adds, and send it as a GitHub issue or an email from your own browser or mail app. The same item is in the tray menu (the menu bar menu on a Mac). What goes, and what never does, is in [How do I report a problem?](troubleshooting.md#how-do-i-report-a-problem).

## What happens if murmur crashes?

The error is written to a small rotating log in murmur's data folder under `logs/`, and the app relaunches itself exactly once. If the relaunched instance hits trouble too, it stays running in a visibly degraded state instead of looping, and the log has the story. Your dictation history and settings are untouched by any of this.

## Why does silence never insert anything?

Three guards. Before upload: if the recording contains under about a fifth of a second of voiced audio, murmur discards it locally, and your audio never leaves the machine. A take you did not hold a key through (hands-free, or tap to start and stop) also needs a stretch of about a tenth of a second where the sound holds steady, since key clicks, keystrokes, and desk taps fade too fast to count. After transcription, murmur drops any stretch a Whisper model itself scores as silence (not on `whisper-large-v3-turbo`, whose score is always about 0; see [Why did murmur type words I never said, or words in another language, after a quiet take?](troubleshooting.md)), and empty results and the stock phrases speech models hallucinate on silence ("Thank you.") are recognized and dropped. The pill shows a quiet "no speech" instead.

## Where does my data live?

Settings, history, and analytics live in your platform's application data folder, locally. The API key is encrypted at rest, and by default so are the words in your history. Audio goes only to the provider you configured, only when there is speech, and failed uploads are kept in a local `recovery/` folder so nothing is lost. With Learn from my fixes on, the fixes being counted wait in `learned-fixes.json` there, under the same rules as your history. murmur has no servers of its own.

## What is the "getting active" grid on the analytics page?

A GitHub-style activity wall, painted. Every day you dictated is a small blot of paint; the deeper the color, the more words you dictated that day, scaled against your busiest day in the period. A day with no dictation is a faint dot. Today carries an outline, month and weekday labels frame the grid, hovering a day shows its date and word count, and the line above the wall totals the words for the whole period. Each blot's shape comes from its date, so the same history paints the same wall every time.

The period picker shows lifetime by default (everything since your first dictation, padded back to at least a full year so young walls keep their shape) and can jump to any single calendar year back to your first dictation. Your choice stays until you change it, so the wall opens on the same period every time you come back.

The color picker chooses the fill: vibrant orange (the default), your belt color (follows your rank as you are promoted), or any belt color you have already earned; colors you have passed through stay yours for good. Locked colors list how to earn them. Dark colors like the black belt invert the wall automatically: every day sits on a white square and activity paints darker blots on it, so a dark fill never disappears into the background. Earning the black belt also unlocks the invert checkbox, which flips the wall to the white paper look for any fill color you choose (except near-white ones, which would vanish on paper). Cosmetic only; it changes nothing about what is counted.

## Why can I see my desktop through murmur's window?

That is murmur's look on a Mac since November 2026, and on Windows 11 (version 22H2 or newer) since murmur 0.1.21: the window is dark glass, and your desktop shows through it as blurred light and color. The cards, the sidebar, and the top bar are all the same darker glass. Gold marks what matters now: time back, the sidebar line you are on, and the header of that same day in your dictations.

- **Is text still readable over a bright wallpaper or a white page?** Yes. Every piece of text keeps a contrast of at least 4.5 to 1, even with a white page behind the window. Grey and gold text always sit on a card, never on the bare glass. On Windows, the glass shows a white page a little darker than a Mac's does, so the same dark sheet holds there too.
- **My Mac is set to its light look. Why is murmur dark?** murmur is always dark. It tells macOS so, which keeps its title bar and its glass dark whatever your system is set to.
- **Where did Hide words go when I hid the sidebar?** Beside the Home title. A gold brush loop is drawn around it for a moment so you can find it.
- **How do I turn it off?** Open Settings, Look, and pick **Solid** under **Behind the cards**. The window becomes solid in your theme's colors, with a soft gold glow from the top, at once and with no restart; pick **Desktop** to bring the glass back. To turn see-through effects off for your whole computer instead, turn on System Settings, Accessibility, Display, **Reduce transparency** on a Mac, or turn off Settings, Personalization, Colors, **Transparency effects** on Windows. murmur follows those at once too.
- **Which computers get the glass?** Macs, and PCs on Windows 11 version 22H2 or newer. On Windows 10, older Windows 11 and Linux the window is solid with the gold glow. To check your version on Windows, press Windows+R, type `winver` and press Enter.
- **The window looks wrong on my PC. Can I turn the glass off just for murmur?** Yes: pick **Solid** under Settings, Look, **Behind the cards**. If the window looks wrong before you can reach Settings, quit murmur from the tray, open PowerShell, run `setx MURMUR_WINDOWS_GLASS 0`, then open murmur from the Start menu: the window stays solid. To undo it, run `reg delete HKCU\Environment /v MURMUR_WINDOWS_GLASS /f` and reopen murmur. Tell us what you saw at support@murmurapp.app.
- **Does it change the pill?** No. The small pill that shows while you dictate keeps its own look.

## How do I change murmur's theme?

Open Settings, **Look**, and pick a tile under **Theme**. Each tile shows its theme in small; a locked tile is dimmed and says what earns it. The window changes at once, and the pick is kept after a restart.

- **Night studio** is everyone's and the default.
- **Rice paper** comes with the white belt: tea-stained paper with burnt edges, ink flecks in the corners and 1 vermilion drip. It is the 1 light theme, with ink text on paper, and it stays still.
- **Morning mist** and **Moonlit** come with the blue belt. Moonlit is a painted theme: a navy night with a pale moon and red petals drifting past the cards.
- **Great wave** comes with the purple belt: an indigo sea with curling, foam-white crests, a red sun and a far mountain. The swell rolls slowly along the bottom.
- **Ember** comes with the brown belt: a charcoal ground lit by a fire below, flame ribbons at the edges and sparks rising.
- **Red storm** comes with the black belt, the heaviest: near-black, a dim red moon, slanting rain and a crimson sash stirring in the wind.
- Each belt theme is for everyone who earns that belt, with or without murmur Pro. More themes are coming for murmur Pro.

The paintings never use the amber that means the mic is live or the red that means something went wrong, so those still mean what they always have.

The small pill that shows while you dictate keeps its own look in every theme.

## Why does Rice paper look older as the day goes on?

Rice paper wears with your day. Every dictation adds a stroke to today's painting on Wrap-up, and the paper ages along with it in 4 steps: it yellows and darkens, its burnt edges go deeper and fray, more tea stains bloom, 2 fold lines come in, and the vermilion drip runs further down. Today's painting is sized to a typical day for you, so the paper is at its most worn once today's painting is finished. The next day starts on fresh paper, and so does clearing your history.

- **Do the cards change too?** A little. They age with the paper but less, so a card always stands out lighter than the paper behind it, and every word on it keeps a 4.5 to 1 contrast at every step.
- **Does it move?** No. The paper changes only when it reaches its next step, so it looks the same with Reduce motion on.
- **What about the tile in Look?** The Rice paper tile always shows fresh paper.

## What is Behind the cards?

Settings, Look, **Behind the cards** picks what fills murmur's window behind the cards, in your theme's colors:

- **Painting** (the default on a painted theme like Moonlit) shows the theme's painting. Themes without a painting, like night studio and morning mist, do not offer it.
- **Desktop** shows your desktop through the glass. That works on a Mac, and on Windows 11 version 22H2 or newer.
- **Solid** fills the window with the theme's own ink and a soft gold glow from the top. Nothing shows through, and the glass levels do not apply. Solid is free for everyone.

The choice is 1 setting shared by every theme, so Solid picked on night studio also covers Moonlit's painting.

- **Why is Desktop greyed out?** Your desktop cannot show through the window right now, and the line under the row says why: Reduce transparency is on (Mac), Transparency effects is off (Windows), your system has no glass (Windows 10, Windows 11 older than 22H2, Linux), or Windows glass was switched off with `MURMUR_WINDOWS_GLASS=0` (it stays greyed out until you undo that with the `reg delete` step above). While it is greyed out, the row shows Solid, since that is the window you see. murmur remembers that you picked Desktop: when the desktop can show through again, Desktop comes back by itself.
- **Which is easiest to read?** All 3 are. Every word keeps a contrast of at least 4.5 to 1 on each of them.

Rice paper has no Behind the cards choice: the paper is the window itself, so it always shows.

## What do the glass levels do?

Settings, Look, **Glass** sets how much the cards let through: **Soft**, **Clear**, or **Clearest**. The choice is part of murmur Pro; without Pro the glass is Clear. It only changes anything where your desktop shows through the window; where the window is solid (Solid picked under Behind the cards, Windows 10, older Windows 11, Reduce transparency on, or Transparency effects off), the row is greyed out and the cards keep their own ink. Every level keeps your words easy to read, held to a 4.5 to 1 contrast over even a white page behind the window. That is why Clearest lets the cards show more but never thins the window's own dark sheet. Rice paper is paper all the way through, so it has no glass and the row is greyed out while you wear it.

## Can I stop the painting from moving?

Yes. Settings, Look, **Motion** has **Off**, **Slow**, **Normal** (the default), and **Lively**. A painting only moves while murmur's window is showing and in front, and it stays still whenever your system's Reduce motion is on (on a Mac: System Settings, Accessibility, Display, Reduce motion). Off, or Reduce motion, shows a still, finished painting. Rice paper never moves, so it has no Motion row.

## Can my accent color change the rest of the app?

Yes. The accent you pick under Settings, Look (any earned belt color, or the special accents like ember and moonlight) also tints data emphasis in the GUI: the journey's painted gates (the words stroke and the tally marks). The default signal amber stays reserved for live recording states, so choosing it leaves the gates in your belt's own color. The 14-day chart on the analytics tab is painted in ink instead (rice dabs with today in gold) and does not follow the accent.

## Why don't I see murmur notifications on my Mac?

Almost always a macOS permission. The Test button on the Daily recap row (Settings, Time back and recap) fires a real notification through the same pipe as belt promotions and achievements, so use it to check. If nothing appears: open System Settings, then Notifications, find the app in the list, switch Allow Notifications on, and pick the Banners or Alerts style. While running from source the app is listed as Electron; the installed app is listed as murmur. Notifications also stay hidden while a Focus mode is on.

## How do I control when murmur updates?

Settings, System, **Updates** has 3 choices:

- **Automatic**, the default. murmur checks every few hours, downloads quietly, and installs when you quit.
- **Ask first.** murmur checks and tells you when a version is ready. Nothing downloads until you click: the notification, Download or Check for updates in Settings, or the Download or Check for updates item in murmur's menu.
- **Off.** murmur asks GitHub for nothing. Security fixes will not reach you, so check the [releases page](https://github.com/lbwalton/murmur/releases) yourself. On a Mac, an update that had already finished downloading still installs when you quit.

The provider list has its own switch, because it is a separate request to GitHub. Both are explained on the [privacy page](https://murmurapp.app/privacy/).

## How do I update murmur right now?

Click the murmur icon in the menu bar on a Mac, or in the tray on Windows, and pick **Check for updates**. It sits just above Quit murmur. The same item is in the murmur menu at the top left of a Mac while the Settings window is in front, and as a **Check for updates** button under Settings, System, Updates.

- **A newer version exists.** It downloads right away, with Ask first too, since the click is your ask. The item reads Downloading and the version until it is done; Settings, System, Updates shows how much is in.
- **The download is done.** The item reads **Restart to update to** and the version. Click it, and murmur closes, installs the update, and opens again by itself about 15 seconds later. The item reads Restarting while it gets ready. Settings, System, Updates has the same button as **Restart now**, and clicking the update ready notification does the same.
- **You already have the newest version.** A notification says so.
- **The check fails.** A notification says so; check your internet connection and try again. Dictation keeps working either way.

murmur never restarts in the middle of a take. If you are recording, your words are still on their way, or a hands-free take is locked, the item reads **Restart after this take**, and murmur restarts once the words land.

With Updates set to Off, the item is hidden, so murmur still asks GitHub for nothing.

## Where do I see what changed in an update?

The home tab keeps a quiet what's new line beside its title; a small amber dot appears when the running version is newer than the last one you looked at. Open it to read the current version's changes in plain language. The same text lives in the repo's CHANGELOG.md and on each GitHub release.

## Where are the licenses for the open source code inside murmur?

At the foot of murmur's window, click **open source notices**. A folder opens with 4 files, all on your computer, so it works offline:

- `LICENSE.txt`: murmur's own license, GPL-3.0.
- `THIRD-PARTY-NOTICES.txt`: the packages murmur adds, each with its license.
- `LICENSE.electron.txt`: the license of Electron, which murmur is built on.
- `LICENSES.chromium.html`: Chromium, Node.js, FFmpeg, and the hundreds of smaller projects inside Electron. It opens in your browser.

On a Mac the folder is inside the app, at `murmur.app/Contents/Resources/licenses`. On Windows it is `resources\licenses` in the folder murmur is installed in.

## What is the Price refresh setting?

murmur ships with a provider catalog: presets, model rates, and billing notes, each rate carrying the date it was verified against the vendor. Price refresh lives under Settings, Provider and keys, Cost and defaults. With it on (the default), murmur downloads the newest catalog from the murmur repo once at launch, so the cost estimates stay current between app updates. It is a read-only file fetch from the same GitHub host the auto-updater already contacts, with nothing about you attached. Turn it off and murmur uses the rates this version shipped with. Either way, dictation never waits on it.

## How is Provider and keys laid out?

From the top: a **running now** strip that says which provider and model run speech and which run cleanup; your profiles as cards (murmur Pro); then 4 groups, each with its settings inset in a darker well: **speech** (provider, model, base URL, key), **cleanup** (Runs on, then its model, or its own provider, model, and key), **saved keys** (every key by provider, with what it is used for now), and **cost and defaults** (the cost estimate, price refresh, and the Groq defaults).

## What is the cleanup connection?

By default one provider handles both transcription and the cleanup pass. Setting the Cleanup group's **Runs on** to **Its own provider** gives cleanup its own base URL, model, and encrypted key, so you can mix providers (Groq speech, OpenRouter cleanup). [How do I run cleanup on a different provider?](providers.md#how-do-i-run-cleanup-on-a-different-provider) walks through it with OpenRouter, and [Which AI models can clean up my words?](providers.md#which-ai-models-can-clean-up-my-words) lists what works, Claude and OpenAI included.

## What are provider profiles?

A murmur Pro convenience: save your whole setup under a name and switch setups in 1 click from the cards at the top of Provider and keys. Since this version a profile holds speech (provider, base URL, model), cleanup (same as speech, or its own provider, base URL, and model), and the notes sorting and Transform connections. Keys never go in a profile: they stay under Saved keys, 1 per provider, so switching uses each provider's saved key without pasting it again. Change a setting and the active card says changed, with Save, Save as new, and Undo. Profiles saved by 0.1.17 or earlier apply their speech settings only until you save them again. The full guide is [How do I switch between whole provider setups?](providers.md#how-do-i-switch-between-whole-provider-setups). Without Pro, everything works as 1 setup.

## What is in the murmur Pro section?

The last section in settings, under App in the rail. What it shows depends on whether Pro is yours:

- **Free:** one block that says why Pro exists (the free app is complete and stays complete; Pro funds it), the 3 extras Pro adds (provider profiles, early access, priority support), a Get Pro button with the one-time price that opens the checkout, and the key field with Activate at the foot. Press Return in the key field to activate.
- **Pro:** Pro is active (or Founding member, with the founding member promise), the date you became a supporter, and Deactivate. Below it, **Paint the mark each day** (on by default) turns the daily brush fill of the header's Pro mark on or off; see [murmur Pro](pro.md#what-happens-to-the-pro-mark-when-i-open-murmur-each-day).
- **Deactivated:** your key is still saved on this machine; Reactivate brings Pro back in one click, and Forget key deletes it.

A small gold PRO mark sits beside murmur Pro in the rail and in the section title: filled when Pro is yours, outlined when it is on offer. The Profiles row under Provider and keys carries the same mark, outlined until Pro is yours, then filled. [Where the mark appears](pro.md#where-does-the-pro-mark-appear-and-what-does-it-mean).
