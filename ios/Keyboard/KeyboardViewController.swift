// SPDX-License-Identifier: GPL-3.0-only
// The murmur keyboard, a dictation pad (ios/prd.json IOS-008, IOS-009):
// tap the pill to start a take and again to stop it. With no session
// running, the first tap opens murmur, which starts one already
// listening; you swipe back and keep talking. During a session a tap
// starts a take without leaving your app. The keyboard only asks the app
// for a take under its own id, signals it (start, stop, cancel, end), and
// reads the mailbox; it never touches the microphone or the network.
// Words land at the cursor once, or wait as Insert last when you left the
// field before they arrived. The pill is drawn from the take's stage and
// the loudness the app writes to the app group (IOS-010), with a light tap
// when a take starts and when it stops. Note in the pill's menu makes the
// next take a note, saved in murmur instead of typed (IOS-023). With text
// selected, Transform in the menu starts a take that says how to change
// it; the rewrite goes in its place, and Insert last brings back the
// original (IOS-024). The keyboard opens on letters with the pill on top,
// and types with or without Full Access; a key beside 123 switches to
// the pad, the big pill alone, and the keyboard keeps your pick (IOS-034,
// App Review 4.4.1).
import UIKit

final class KeyboardViewController: UIInputViewController {
    private let pad = PadView()
    private let letters = LettersView()
    /// Both faces, kept current; one is on screen.
    private var faces: [any KeyboardFace] { [pad, letters] }
    private let memory = UserDefaults.standard
    private lazy var mode = Typing.Mode.load(from: memory)
    private var page = Typing.Page.letters
    private var shift = Typing.Shift.off
    private var lastShift: Date?
    private var lastSpace: Date?
    /// The field's keyboard type, so a move to a number field turns to
    /// numbers.
    private var fieldType: UIKeyboardType?
    private var height: NSLayoutConstraint?
    private var listener: SignalListener?
    /// The take this keyboard is waiting on, kept across keyboards.
    private var waiting: Pad.Waiting? {
        didSet { Pad.Waiting.save(waiting, to: memory) }
    }
    /// The phase of that take, as the mailbox last said.
    private var phase: MailboxEntry.Phase?
    private var visible = false
    private var deleteRepeat: Timer?
    private var noAnswer: Timer?
    /// When this keyboard last saw the selection change, by the clipboard's
    /// count: only a copy made after counts as the selection (IOS-024).
    private var mark = Pad.SelectionMark(selected: nil, count: UIPasteboard.general.changeCount)
    /// A rewrite looks for its selection once more before it waits, since a
    /// keyboard back from murmur may not have the selection yet.
    private var lookedAgain = false
    private var lookAgain: Timer?
    /// Brings the pill back to rest after it shows how a take ended.
    private var rest: Timer?
    private let haptic = UIImpactFeedbackGenerator(style: .light)
    /// The next take is a note, kept across keyboards until it starts.
    private var noteNext: Bool {
        get { memory.bool(forKey: "noteNext") }
        set { memory.set(newValue, forKey: "noteNext") }
    }
    /// murmur's link to the note that just landed, for Open note.
    private var noteLink: URL?

    override func viewDidLoad() {
        super.viewDidLoad()
        let height = view.heightAnchor.constraint(equalToConstant: LettersView.height)
        height.priority = .defaultHigh
        height.isActive = true
        self.height = height
        for face in faces {
            face.translatesAutoresizingMaskIntoConstraints = false
            face.globe.addTarget(self, action: #selector(handleInputModeList(from:with:)), for: .allTouchEvents)
            face.pill.addTarget(self, action: #selector(tapPill), for: .touchUpInside)
            face.space.addTarget(self, action: #selector(tapSpace), for: .touchUpInside)
            face.returnKey.addTarget(self, action: #selector(tapReturn), for: .touchUpInside)
            face.insertLast.addTarget(self, action: #selector(tapInsertLast), for: .touchUpInside)
            face.openNote.addTarget(self, action: #selector(tapOpenNote), for: .touchUpInside)
            face.delete.addTarget(self, action: #selector(deleteDown), for: .touchDown)
            face.delete.addTarget(self, action: #selector(deleteUp), for: [.touchUpInside, .touchUpOutside, .touchCancel])
            face.pill.addTarget(self, action: #selector(pillDown), for: .touchDown)
            face.wave.level = { LevelFile.shared.read()?.level ?? 0 }
            face.status.text = Pad.idleHint
        }
        pad.letters.addTarget(self, action: #selector(showLetters), for: .touchUpInside)
        letters.padKey.addTarget(self, action: #selector(showPad), for: .touchUpInside)
        letters.keys.characterTapped = { [weak self] character in self?.type(character) }
        letters.keys.pageTapped = { [weak self] page in self?.turn(to: page) }
        letters.keys.shiftTapped = { [weak self] in self?.tapShift() }
        show()
        listener = SignalListener([.changed, .busy]) { [weak self] signal in
            signal == .busy ? self?.heardBusy() : self?.refresh()
        }
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        visible = true
        for face in faces { face.setFullAccess(hasFullAccess) }
        fieldType = textDocumentProxy.keyboardType
        page = Typing.startPage(fieldType)
        shift = .off
        show()
        capitalize()
        // Tells first run the keyboard is added with Full Access (IOS-011);
        // without Full Access it cannot write, which says the same.
        if hasFullAccess { KeyboardReport(fullAccess: true, at: .now).write() }
        applyLook()
        noteSelection()
        waiting = Pad.Waiting.load(from: memory)
        // A take that opened murmur is taken over by the keyboard you come
        // back to, and lands in its field.
        if var opened = waiting, opened.opened, !opened.adopted {
            opened.adopt(textDocumentProxy.documentIdentifier)
            waiting = opened
        }
        refresh()
        // Back from murmur, its take should be in the mailbox by now.
        if waiting?.opened == true, phase == nil { expectAnswer(within: 3, else: Pad.noAnswer) }
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        visible = false
        // A take still starting or listening when the keyboard goes away is
        // dropped; one being transcribed comes back as Insert last. A take
        // that opened murmur goes on while you go there, and is dropped like
        // any other once a keyboard has taken it over.
        if let waiting, waiting.cancelsOnLeave(phase: phase) {
            Signal.cancel.post()
            end(nil)
        }
        noAnswer?.invalidate()
        deleteUp()
    }

    override func viewWillLayoutSubviews() {
        super.viewWillLayoutSubviews()
        pad.globe.isHidden = !needsInputModeSwitchKey
        letters.keys.showsGlobe = needsInputModeSwitchKey
        setReturnTitle()
    }

    override func textDidChange(_ textInput: (any UITextInput)?) {
        super.textDidChange(textInput)
        setReturnTitle()
        noteSelection()
        let type = textDocumentProxy.keyboardType
        if type != fieldType {
            fieldType = type
            turn(to: Typing.startPage(type))
        }
        capitalize()
    }

    override func selectionDidChange(_ textInput: (any UITextInput)?) {
        super.selectionDidChange(textInput)
        noteSelection()
    }

    /// Marks when the selection changed, by the clipboard's count.
    private func noteSelection() {
        mark.see(textDocumentProxy.selectedText, count: UIPasteboard.general.changeCount)
    }

    @objc private func pillDown() {
        haptic.prepare()
        // A look chosen in murmur while the keyboard stayed up reaches the
        // pill before the take it starts.
        applyLook()
    }

    /// The pill's style and accent, from the app group (IOS-020).
    private func applyLook() {
        let look = PillLook.read()
        for face in faces {
            face.wave.style = look.style
            face.wave.palette = look.palette
        }
    }

    @objc private func tapPill() {
        switch (waiting, phase) {
        case (.some, .listening?):
            haptic.impactOccurred()
            Signal.stop.post()
            // The app moves on to working within a moment; when it does not,
            // it is no longer there.
            expectAnswer(within: 4, else: Pad.stoppedAnswering)
        case (.some, _):
            // This keyboard's take is still starting or being transcribed.
            break
        case (nil, _):
            let note = noteNext
            noteNext = false
            begin(note: note, original: nil)
        }
    }

    /// Transform in the pill's menu (IOS-024): a take that says how to
    /// change the selected text. A selection longer than a sentence is
    /// taken whole from the clipboard, or not at all.
    private func transform(_ shown: String) {
        guard waiting == nil else { return }
        noteSelection()
        let selected = textDocumentProxy.selectedText ?? shown
        // Only a copy made since this selection was seen can be it; the
        // count is read without asking to paste.
        let pasteboard = UIPasteboard.general
        let copied = mark.copiedSince(pasteboard.changeCount) && pasteboard.hasStrings ? pasteboard.string : nil
        let original = Pad.isWhole(selected) ? selected : Pad.whole(selected, clipboard: copied)
        guard let original else {
            say(Pad.copyFirst)
            return
        }
        begin(note: false, original: original, selected: selected)
    }

    /// Starts a take under a new id: a note, a transform of the original,
    /// or words to type.
    private func begin(note: Bool, original: String?, selected: String? = nil) {
        let take = UUID()
        guard let mailbox = Mailbox.shared else { return }
        haptic.impactOccurred()
        rest?.invalidate()
        // The last take's ending gives way to the new take at once.
        setStage(.idle)
        mailbox.ask(take, note: note, selection: original)
        offer(nil)
        noteLink = nil
        phase = nil
        lookedAgain = false
        if SessionState.read().isOn() {
            waiting = Pad.Waiting(take: take, opened: false, field: textDocumentProxy.documentIdentifier, at: .now, original: original, selected: selected)
            say("Starting")
            Signal.start.post()
            // A running session answers within a moment; when it does not,
            // murmur was closed, so open it with the same take. A late
            // answer to the start and the link are one take.
            expectAnswer(within: 2) { [weak self] in
                self?.openMurmur(take, note: note, original: original, selected: selected)
            }
        } else {
            openMurmur(take, note: note, original: original, selected: selected)
        }
    }

    /// Opens murmur with the take's link; murmur starts the session and the
    /// take, and you swipe back.
    private func openMurmur(_ take: UUID, note: Bool, original: String?, selected: String?) {
        Mailbox.shared?.ask(take, note: note, selection: original)
        guard let url = TakeLink.url(for: take), let scene = view.window?.windowScene else {
            end(Pad.openRefused)
            return
        }
        waiting = Pad.Waiting(take: take, opened: true, field: nil, at: .now, original: original, selected: selected)
        say(Pad.opening)
        scene.open(url, options: nil) { [weak self] opened in
            MainActor.assumeIsolated {
                if !opened, self?.waiting?.take == take { self?.end(Pad.openRefused) }
            }
        }
    }

    /// Ends the take with a line when the mailbox has not moved on in time.
    private func expectAnswer(within seconds: TimeInterval, else line: String) {
        expectAnswer(within: seconds) { [weak self] in
            Signal.cancel.post()
            self?.end(line)
        }
    }

    private func expectAnswer(within seconds: TimeInterval, otherwise: @escaping @MainActor () -> Void) {
        let waitingOn = phase
        noAnswer?.invalidate()
        noAnswer = Timer.scheduledTimer(withTimeInterval: seconds, repeats: false) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self, self.visible, self.waiting != nil, self.phase == waitingOn else { return }
                otherwise()
            }
        }
    }

    private func heardBusy() {
        guard waiting != nil, phase == nil else { return }
        noAnswer?.invalidate()
        end(Pad.busy)
    }

    /// Opens the note that just landed in murmur, which hands it on to
    /// Obsidian when the notes are in a vault: a keyboard may open no app
    /// but its own (App Review Guidelines 4.4.1).
    @objc private func tapOpenNote() {
        guard let noteLink, let scene = view.window?.windowScene else { return }
        scene.open(noteLink, options: nil, completionHandler: nil)
    }

    private func showOpenNote(_ link: URL?) {
        noteLink = link
        offer(link == nil ? nil : .openNote)
    }

    @objc private func tapInsertLast() {
        if let words = Mailbox.shared?.claim() { insert(words) }
        offer(nil)
    }

    /// Space, or a period after a word when it follows a space at once, as
    /// on iOS's own keyboard.
    @objc private func tapSpace() {
        let now = Date.now
        if let last = lastSpace, now.timeIntervalSince(last) < Typing.doubleSpace,
           Typing.makesPeriod(before: textDocumentProxy.documentContextBeforeInput) {
            textDocumentProxy.deleteBackward()
            textDocumentProxy.insertText(". ")
            lastSpace = nil
        } else {
            textDocumentProxy.insertText(" ")
            lastSpace = now
        }
        capitalize()
    }

    @objc private func tapReturn() {
        textDocumentProxy.insertText("\n")
        lastSpace = nil
        capitalize()
    }

    /// A letter, number, or symbol, a capital while shift is on.
    private func type(_ character: String) {
        textDocumentProxy.insertText(Typing.typed(character, page: page, shift: shift))
        lastSpace = nil
        shift = Typing.afterTyping(shift)
        letters.keys.show(page: page, shift: shift)
        capitalize()
    }

    private func tapShift() {
        let now = Date.now
        let quick = lastShift.map { now.timeIntervalSince($0) < Typing.quickTap } ?? false
        shift = Typing.tapShift(shift, quickSecondTap: quick)
        lastShift = shift == .locked ? nil : now
        letters.keys.show(page: page, shift: shift)
    }

    private func turn(to page: Typing.Page) {
        self.page = page
        lastSpace = nil
        if page == .letters, shift != .locked { shift = .off }
        letters.keys.show(page: page, shift: shift)
        capitalize()
    }

    /// A capital at the start of a sentence, as the field asks, unless
    /// caps lock is on.
    private func capitalize() {
        guard shift != .locked else { return }
        // An app that will not say what is before the cursor gets a capital
        // only in an empty field.
        let before = textDocumentProxy.documentContextBeforeInput ?? (textDocumentProxy.hasText ? nil : "")
        let capital = page == .letters && Typing.capitalizes(before: before, type: textDocumentProxy.autocapitalizationType ?? .sentences)
        shift = capital ? .once : .off
        letters.keys.show(page: page, shift: shift)
    }

    @objc private func showPad() {
        mode = .pad
        mode.save(to: memory)
        show()
    }

    @objc private func showLetters() {
        mode = .letters
        mode.save(to: memory)
        show()
    }

    /// Puts the face for the mode on screen and takes the other away, so
    /// only one pill moves.
    private func show() {
        let shown: any KeyboardFace = Typing.shown(mode, fullAccess: hasFullAccess) == .pad ? pad : letters
        height?.constant = shown === pad ? PadView.height : LettersView.height
        guard shown.superview == nil else { return }
        for face in faces where face !== shown { face.removeFromSuperview() }
        view.addSubview(shown)
        NSLayoutConstraint.activate([
            shown.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            shown.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            shown.topAnchor.constraint(equalTo: view.topAnchor),
            shown.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        letters.keys.show(page: page, shift: shift)
    }

    private func say(_ line: String) {
        pad.status.text = line
        letters.status.text = Typing.barLine(line)
    }

    private func setStage(_ stage: PillStage) {
        for face in faces { face.setStage(stage) }
    }

    private func offer(_ offer: PadView.Offer?) {
        for face in faces { face.offer(offer) }
    }

    /// Delete repeats while held, after a short pause.
    @objc private func deleteDown() {
        textDocumentProxy.deleteBackward()
        lastSpace = nil
        deleteRepeat?.invalidate()
        deleteRepeat = Timer.scheduledTimer(withTimeInterval: 0.45, repeats: false) { [weak self] _ in
            MainActor.assumeIsolated {
                self?.deleteRepeat = Timer.scheduledTimer(withTimeInterval: 0.08, repeats: true) { [weak self] _ in
                    MainActor.assumeIsolated { self?.textDocumentProxy.deleteBackward() }
                }
            }
        }
    }

    @objc private func deleteUp() {
        let held = deleteRepeat != nil
        deleteRepeat?.invalidate()
        deleteRepeat = nil
        if held { capitalize() }
    }

    private func setReturnTitle() {
        let title = Pad.returnTitle(textDocumentProxy.returnKeyType ?? .default)
        letters.keys.returnTitle = title
        guard pad.returnKey.configuration?.title != title else { return }
        var look = pad.returnKey.configuration
        look?.title = title
        pad.returnKey.configuration = look
        pad.returnKey.accessibilityLabel = title
    }

    /// A long press on the pill holds Transform while text is selected
    /// (IOS-024), Note (IOS-023), and End session while one runs.
    private func setPillMenu() {
        let armed = noteNext
        var items: [UIMenuElement] = [
            // Asked each time the menu opens, so it follows the selection.
            // A field that keeps its selection from keyboards never offers it.
            UIDeferredMenuElement.uncached { [weak self] completion in
                MainActor.assumeIsolated {
                    guard let self, self.waiting == nil, let selected = self.textDocumentProxy.selectedText,
                          !selected.allSatisfy(\.isWhitespace) else {
                        completion([])
                        return
                    }
                    completion([
                        UIAction(title: Pad.transformMenu, image: UIImage(systemName: "wand.and.stars")) { [weak self] _ in
                            self?.transform(selected)
                        }
                    ])
                }
            },
            Self.action(Pad.noteItem(armed: armed)) { [weak self] in
                guard let self else { return }
                self.noteNext = !armed
                if self.waiting == nil { self.say(self.noteNext ? Pad.noteNext : Pad.idleHint) }
                self.setPillMenu()
            }
        ]
        if SessionState.read().isOn() {
            items.append(UIAction(title: "End session", image: UIImage(systemName: "stop.circle")) { _ in Signal.end.post() })
        }
        let menu = UIMenu(children: items)
        for face in faces { face.pill.menu = menu }
    }

    /// A menu item, checked while it is on.
    private static func action(_ item: Pad.MenuItem, _ handler: @escaping @MainActor () -> Void) -> UIAction {
        UIAction(title: item.title, image: UIImage(systemName: item.symbol), state: item.on ? .on : .off) { _ in handler() }
    }

    /// Reads the mailbox and does what the newest entry asks, only while
    /// this keyboard is on screen.
    private func refresh() {
        guard visible, hasFullAccess, let mailbox = Mailbox.shared else { return }
        setPillMenu()
        let entry = mailbox.read()
        if let entry, entry.take == waiting?.take, entry.phase != phase {
            phase = entry.phase
            noAnswer?.invalidate()
            // Transcribing and polish can take a while, but not forever.
            if phase == .working { expectAnswer(within: 90, else: Pad.stoppedAnswering) }
        }
        if let stage = Pad.stage(waiting: waiting != nil, phase: phase, ending: rest?.isValid == true) {
            // A keyboard that comes back with no take rests its pill, and the
            // old stage's line goes with it.
            if stage == .idle, waiting == nil, pad.wave.stage != .idle { say(noteNext ? Pad.noteNext : Pad.idleHint) }
            setStage(stage)
        }
        let sameField = waiting?.sameField(as: textDocumentProxy.documentIdentifier) ?? false
        switch Pad.react(to: entry, mine: waiting?.take, sameField: sameField, visible: visible) {
        case .insert(let take) where waiting?.original != nil:
            // A rewrite goes in only over the text it rewrites; otherwise it
            // waits as Insert last and the selection stays as it was.
            switch Pad.landing(replaces: waiting?.replaces(textDocumentProxy.selectedText) == true, lookedAgain: lookedAgain) {
            case .replace:
                guard let words = mailbox.claim(take) else { return end(nil) }
                textDocumentProxy.insertText(words)
                mark.typed(count: UIPasteboard.general.changeCount)
                end(Pad.rewritten, showing: .inserted)
                offer(.insertLast)
            case .lookAgain:
                lookedAgain = true
                lookAgain?.invalidate()
                lookAgain = Timer.scheduledTimer(withTimeInterval: 0.6, repeats: false) { [weak self] _ in
                    MainActor.assumeIsolated { self?.refresh() }
                }
            case .offer:
                mailbox.offer(take)
                end(Pad.selectionMoved)
                offer(.insertLast)
            }
        case .insert(let take):
            if let words = mailbox.claim(take) { insert(words) }
            end(nil, showing: .inserted)
        case .offerInsertLast:
            offer(.insertLast)
            if let take = entry?.take { mailbox.offer(take) }
            if entry?.take == waiting?.take { end(nil) }
        case .status(let line):
            say(line)
            if phase == .nothing { end(line, showing: .noSpeech) }
            if phase == .failed { end(line, showing: .error) }
            if phase == .noted {
                end(line, showing: .inserted)
                showOpenNote(Pad.noteLink(entry))
            }
        case .none:
            break
        }
    }

    private func insert(_ words: String) {
        textDocumentProxy.insertText(Pad.spaced(words, after: textDocumentProxy.documentContextBeforeInput))
        mark.typed(count: UIPasteboard.general.changeCount)
    }

    /// Ends the take: the pill shows how it ended for a moment, then rests.
    private func end(_ line: String?, showing stage: PillStage = .idle) {
        // An ask murmur never answered is taken back, selection and all.
        if let waiting, phase == nil { Mailbox.shared?.withdraw(waiting.take) }
        waiting = nil
        phase = nil
        noAnswer?.invalidate()
        lookAgain?.invalidate()
        lookedAgain = false
        setStage(stage)
        say(line ?? (noteNext ? Pad.noteNext : Pad.idleHint))
        rest?.invalidate()
        guard stage != .idle else { return }
        rest = Timer.scheduledTimer(withTimeInterval: 2.5, repeats: false) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self, self.waiting == nil else { return }
                self.setStage(.idle)
            }
        }
    }
}
