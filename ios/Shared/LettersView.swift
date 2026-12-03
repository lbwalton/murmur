// SPDX-License-Identifier: GPL-3.0-only
// The murmur keyboard's letters (ios/prd.json IOS-034): a bar on top with
// the pill in the middle, its line on the left and Insert last or Open note
// on the right, then letters, numbers, and symbols with
// shift, delete, globe, the pad key, space, and return, laid out by Typing.
// Without Full Access the bar says how to turn dictation on, and the
// letters type all the same (App Review 4.4.1). Kept in Shared so the app
// can preview it; only the keyboard wires it to a text field.
import UIKit

/// What the keyboard draws a take on: the pad, or letters with the pill on
/// top. The keyboard keeps both current and shows one.
@MainActor protocol KeyboardFace: UIView {
    var pill: UIButton { get }
    var wave: PillView { get }
    var status: UILabel { get }
    var insertLast: UIButton { get }
    var openNote: UIButton { get }
    var globe: UIButton { get }
    var space: UIButton { get }
    var delete: UIButton { get }
    var returnKey: UIButton { get }
    func setStage(_ stage: PillStage)
    func offer(_ offer: PadView.Offer?)
    func setFullAccess(_ granted: Bool)
}

extension PadView: KeyboardFace {}

final class LettersView: UIView, KeyboardFace {
    /// The keyboard's height with letters: the bar and four rows of keys.
    static let height: CGFloat = 268
    static let barHeight: CGFloat = 52

    let pill = UIButton(type: .system)
    let wave = PillView()
    let status = UILabel()
    let insertLast = UIButton(type: .system)
    let openNote = UIButton(type: .system)
    let fullAccess = UILabel()
    let keys = KeysView()

    var globe: UIButton { keys.globe }
    var space: UIButton { keys.space }
    var delete: UIButton { keys.delete }
    var returnKey: UIButton { keys.returnKey }
    /// Switches to the pad, the big pill alone.
    var padKey: UIButton { keys.padKey }

    private var granted = true
    private var offered: PadView.Offer?

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = UIColor(Tokens.ink)
        maximumContentSizeCategory = .accessibilityMedium

        var pillLook = UIButton.Configuration.filled()
        pillLook.cornerStyle = .capsule
        pillLook.baseBackgroundColor = UIColor(Tokens.panelLift)
        pill.configuration = pillLook
        wave.translatesAutoresizingMaskIntoConstraints = false
        wave.isUserInteractionEnabled = false
        pill.addSubview(wave)
        setStage(.idle)

        for label in [status, fullAccess] {
            label.font = .preferredFont(forTextStyle: .footnote)
            label.adjustsFontForContentSizeCategory = true
            label.textColor = UIColor(Tokens.textDim)
            label.numberOfLines = 3
            label.adjustsFontSizeToFitWidth = true
            label.minimumScaleFactor = 0.6
        }
        // The line ends against the pill, beside it.
        status.textAlignment = .right
        // The line shares the bar with the pill and an offer, so it stops
        // growing sooner than the pad's, as a keyboard's own text does.
        status.maximumContentSizeCategory = .extraLarge
        fullAccess.textAlignment = .center
        fullAccess.numberOfLines = 2
        fullAccess.text = Typing.fullAccessLine
        fullAccess.isHidden = true

        var offerLook = UIButton.Configuration.plain()
        offerLook.baseForegroundColor = UIColor(Tokens.brand)
        offerLook.contentInsets = NSDirectionalEdgeInsets(top: 4, leading: 6, bottom: 4, trailing: 6)
        offerLook.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { attributes in
            var attributes = attributes
            attributes.font = UIFont.preferredFont(forTextStyle: .subheadline)
            return attributes
        }
        offerLook.title = "Insert last"
        insertLast.configuration = offerLook
        offerLook.title = Pad.openNote
        openNote.configuration = offerLook
        for button in [insertLast, openNote] {
            // Each offer has half the bar beside the pill, so it stops
            // growing where the line does.
            button.maximumContentSizeCategory = .extraLarge
            button.isHidden = true
            button.setContentHuggingPriority(.required, for: .horizontal)
            button.setContentCompressionResistancePriority(.required, for: .horizontal)
        }

        // The pill sits in the middle of the bar, where a thumb reaches it
        // from either side (LB, 2026-12-03). Its line sits on one side of it
        // and Insert last or Open note on the other, so the line keeps its
        // say when an offer shows.
        let bar = UILayoutGuide()
        addLayoutGuide(bar)
        let offers = UIStackView(arrangedSubviews: [insertLast, openNote])
        offers.axis = .horizontal
        offers.alignment = .center
        for view in [pill, status, offers, fullAccess, keys] as [UIView] {
            view.translatesAutoresizingMaskIntoConstraints = false
            addSubview(view)
        }
        // Before iOS gives the keyboard its width the sides have no room;
        // these give way quietly then.
        let toEdges = [
            status.leadingAnchor.constraint(equalTo: bar.leadingAnchor, constant: 12),
            offers.trailingAnchor.constraint(lessThanOrEqualTo: bar.trailingAnchor, constant: -6)
        ]
        for constraint in toEdges { constraint.priority = .required - 1 }
        NSLayoutConstraint.activate(toEdges + [
            bar.leadingAnchor.constraint(equalTo: leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: trailingAnchor),
            bar.topAnchor.constraint(equalTo: topAnchor),
            bar.heightAnchor.constraint(equalToConstant: Self.barHeight),
            pill.centerXAnchor.constraint(equalTo: bar.centerXAnchor),
            pill.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            pill.widthAnchor.constraint(equalToConstant: 132),
            pill.heightAnchor.constraint(equalToConstant: 40),
            wave.leadingAnchor.constraint(equalTo: pill.leadingAnchor, constant: 20),
            wave.trailingAnchor.constraint(equalTo: pill.trailingAnchor, constant: -20),
            wave.topAnchor.constraint(equalTo: pill.topAnchor, constant: 10),
            wave.bottomAnchor.constraint(equalTo: pill.bottomAnchor, constant: -10),
            status.trailingAnchor.constraint(equalTo: pill.leadingAnchor, constant: -8),
            status.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            // The line shrinks to fit the bar rather than spill onto the keys.
            status.heightAnchor.constraint(lessThanOrEqualToConstant: Self.barHeight),
            offers.leadingAnchor.constraint(equalTo: pill.trailingAnchor, constant: 4),
            offers.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            insertLast.heightAnchor.constraint(equalToConstant: 44),
            openNote.heightAnchor.constraint(equalToConstant: 44),
            fullAccess.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 16),
            fullAccess.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -16),
            fullAccess.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            fullAccess.heightAnchor.constraint(lessThanOrEqualToConstant: Self.barHeight),
            keys.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 3),
            keys.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -3),
            keys.topAnchor.constraint(equalTo: bar.bottomAnchor),
            keys.bottomAnchor.constraint(equalTo: bottomAnchor, constant: -4)
        ])
        pill.setContentCompressionResistancePriority(.required, for: .horizontal)
        status.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        status.setContentHuggingPriority(.defaultLow, for: .horizontal)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("LettersView is built in code") }

    func setStage(_ stage: PillStage) {
        wave.show(stage)
        pill.accessibilityLabel = Pill.label(stage)
        pill.accessibilityHint = stage == .recording ? "Double tap to stop." : nil
    }

    func offer(_ offer: PadView.Offer?) {
        offered = offer
        arrange()
    }

    /// Without Full Access the pill cannot work, so the bar says how to
    /// turn it on, the pad key goes, and the letters type as ever.
    func setFullAccess(_ granted: Bool) {
        self.granted = granted
        keys.showsPad = granted
        arrange()
    }

    private func arrange() {
        pill.isHidden = !granted
        status.isHidden = !granted
        insertLast.isHidden = !granted || offered != .insertLast
        openNote.isHidden = !granted || offered != .openNote
        fullAccess.isHidden = granted
    }
}

/// The keys under the bar, each a button as large as its cell, so a tap
/// between two keys still lands; the drawn key sits inside it.
final class KeysView: UIView {
    let shift = UIButton(type: .system)
    let delete = UIButton(type: .system)
    let globe = UIButton(type: .system)
    let padKey = UIButton(type: .system)
    let space = UIButton(type: .system)
    let returnKey = UIButton(type: .system)
    /// 123 or ABC in the bottom row.
    let bottomPage = UIButton(type: .system)
    /// #+= or 123 beside the punctuation.
    let rowPage = UIButton(type: .system)

    var characterTapped: ((String) -> Void)?
    var pageTapped: ((Typing.Page) -> Void)?
    var shiftTapped: (() -> Void)?

    var showsGlobe = true {
        didSet { if showsGlobe != oldValue { reload() } }
    }

    /// The pad key shows only when the pad can work, with Full Access.
    var showsPad = true {
        didSet { if showsPad != oldValue { reload() } }
    }

    var returnTitle = "Return" {
        didSet { if returnTitle != oldValue { reload() } }
    }

    private(set) var page = Typing.Page.letters
    private(set) var shiftState = Typing.Shift.off
    /// The keys on screen, in the order Typing lays them out.
    private(set) var placed: [(key: Typing.Key, button: UIButton)] = []
    private var pool: [UIButton] = []
    private var persistent: [UIButton] { [shift, delete, globe, padKey, space, returnKey, bottomPage, rowPage] }

    /// The gap around a drawn key inside its cell.
    static let inset = NSDirectionalEdgeInsets(top: 5, leading: 3, bottom: 5, trailing: 3)
    static let letterFont = UIFontMetrics(forTextStyle: .title2).scaledFont(for: .systemFont(ofSize: 23), maximumPointSize: 27)
    static let functionFont = UIFontMetrics(forTextStyle: .body).scaledFont(for: .systemFont(ofSize: 15), maximumPointSize: 19)

    override init(frame: CGRect) {
        super.init(frame: frame)
        for button in persistent { addSubview(button) }
        shift.addTarget(self, action: #selector(tapShift), for: .touchUpInside)
        bottomPage.addTarget(self, action: #selector(tapPage(_:)), for: .touchUpInside)
        rowPage.addTarget(self, action: #selector(tapPage(_:)), for: .touchUpInside)
        reload()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("KeysView is built in code") }

    func show(page: Typing.Page, shift: Typing.Shift) {
        guard page != self.page || shift != shiftState else { return }
        self.page = page
        shiftState = shift
        reload()
    }

    /// Which button is which key, and how each looks, for this page. A
    /// button with no key on this page is hidden, so VoiceOver never finds
    /// it.
    private func reload() {
        let rows = Typing.rows(page)
        var next = 0
        func character() -> UIButton {
            if next == pool.count {
                let button = UIButton(type: .system)
                button.addTarget(self, action: #selector(tapCharacter(_:)), for: .touchUpInside)
                addSubview(button)
                pool.append(button)
            }
            next += 1
            return pool[next - 1]
        }
        var placed: [(key: Typing.Key, button: UIButton)] = []
        for (index, row) in (rows + [Typing.bottom(page, globe: showsGlobe, pad: showsPad)]).enumerated() {
            for key in row {
                let button: UIButton = switch key {
                case .character: character()
                case .shift: shift
                case .delete: delete
                case .globe: globe
                case .pad: padKey
                case .space: space
                case .returnKey: returnKey
                case .page: index == rows.count ? bottomPage : rowPage
                }
                style(button, as: key)
                placed.append((key, button))
            }
        }
        self.placed = placed
        for (index, button) in pool.enumerated() { button.isHidden = index >= next }
        for button in persistent { button.isHidden = !placed.contains { $0.button === button } }
        setNeedsLayout()
    }

    private func style(_ button: UIButton, as key: Typing.Key) {
        let function: Bool = switch key {
        case .character, .space: false
        default: true
        }
        let lit = key == .shift && shiftState != .off
        var look = UIButton.Configuration.filled()
        look.cornerStyle = .fixed
        look.background.cornerRadius = 6
        look.background.backgroundInsets = button.configuration?.background.backgroundInsets ?? Self.inset
        look.baseBackgroundColor = UIColor(lit ? Tokens.text : function ? Tokens.panel : Tokens.panelLift)
        look.baseForegroundColor = UIColor(lit ? Tokens.ink : Tokens.text)
        if function, !lit {
            look.background.strokeColor = UIColor(Tokens.cream14)
            look.background.strokeWidth = 1
        }
        look.contentInsets = .zero
        look.title = Typing.title(key, page: page, shift: shiftState, returnTitle: returnTitle)
        let font: UIFont = if case .character = key { Self.letterFont } else { Self.functionFont }
        look.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { attributes in
            var attributes = attributes
            attributes.font = font
            return attributes
        }
        look.titleLineBreakMode = .byClipping
        look.image = Typing.symbol(key, shift: shiftState).map { UIImage(systemName: $0) } ?? nil
        look.preferredSymbolConfigurationForImage = UIImage.SymbolConfiguration(pointSize: 17, weight: .regular)
        button.configuration = look
        button.accessibilityLabel = Typing.label(key, page: page, shift: shiftState, returnTitle: returnTitle)
        button.accessibilityTraits = key == .shift && shiftState != .off ? [.keyboardKey, .selected] : .keyboardKey
    }

    /// The return key grows to fit a long name, as Emergency call is, and
    /// space gives way.
    private var returnWidth: CGFloat {
        (returnTitle as NSString).size(withAttributes: [.font: Self.functionFont]).width + 24
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let cells = Typing.frames(page, globe: showsGlobe, pad: showsPad, returnWidth: returnWidth, in: bounds)
        let touches = Typing.touchFrames(cells, in: bounds)
        for ((cell, touch), (_, button)) in zip(zip(cells.map(\.1), touches), placed) {
            button.frame = touch
            // A key stretched to the edge keeps its drawn size in its cell,
            // and its letter stays in the middle of the drawn key.
            let leading = cell.minX - touch.minX
            let trailing = touch.maxX - cell.maxX
            var inset = Self.inset
            inset.leading += leading
            inset.trailing += trailing
            let content = NSDirectionalEdgeInsets(top: 0, leading: leading, bottom: 0, trailing: trailing)
            if button.configuration?.background.backgroundInsets != inset || button.configuration?.contentInsets != content {
                button.configuration?.background.backgroundInsets = inset
                button.configuration?.contentInsets = content
            }
        }
    }

    @objc private func tapCharacter(_ sender: UIButton) {
        guard case .character(let c)? = placed.first(where: { $0.button === sender })?.key else { return }
        characterTapped?(c)
    }

    @objc private func tapPage(_ sender: UIButton) {
        guard case .page(let page)? = placed.first(where: { $0.button === sender })?.key else { return }
        pageTapped?(page)
    }

    @objc private func tapShift() {
        shiftTapped?()
    }
}
