// SPDX-License-Identifier: GPL-3.0-only
// The murmur keyboard's letters (ios/prd.json IOS-034, App Review 4.4.1: a
// keyboard types characters and works without Full Access). The keyboard
// opens on letters with the pill on top, and a key beside 123
// switches to the pad, the big pill alone (LB's mix of the 2, 2026-12-01).
// The pad needs Full Access, so without it the keyboard shows letters. Kept
// apart from the keys so the app's tests can hold every rule: the pages,
// shift and caps lock, capitals at the start of a sentence, a period from 2
// spaces, and where each key sits.
import CoreGraphics
import Foundation
import UIKit

enum Typing {
    /// What the keyboard shows: letters with the pill on top, or the pad.
    enum Mode: String, Sendable {
        case letters, pad

        static let defaultsKey = "keyboardMode"

        /// The keyboard's own choice, kept in its own defaults, which need
        /// no Full Access. Letters until you pick the pad.
        static func load(from defaults: UserDefaults) -> Mode {
            Mode(rawValue: defaults.string(forKey: defaultsKey) ?? "") ?? .letters
        }

        func save(to defaults: UserDefaults) {
            defaults.set(rawValue, forKey: Self.defaultsKey)
        }
    }

    /// The mode on screen: the pad cannot work without Full Access, so
    /// without it the keyboard shows letters, whatever you picked.
    static func shown(_ chosen: Mode, fullAccess: Bool) -> Mode {
        fullAccess ? chosen : .letters
    }

    /// The bar's line without Full Access, in place of the pill.
    static let fullAccessLine = "To dictate, turn on Allow Full Access for murmur in Settings, General, Keyboard, Keyboards."
    /// What VoiceOver reads for the key that shows the pad, and for the
    /// pad's key back to letters.
    static let padKeyLabel = "Show the big pill"
    static let lettersKeyLabel = "Show letters"

    /// The line beside the pill, which has less room than the pad's: a
    /// line that ends by pointing at Insert last drops that part, since
    /// Insert last is right beside it.
    static func barLine(_ line: String) -> String {
        line == Pad.selectionMoved ? "The selection changed, so nothing was replaced." : line
    }

    enum Page: Sendable { case letters, numbers, symbols }

    enum Shift: Sendable { case off, once, locked }

    enum Key: Hashable, Sendable {
        case character(String)
        case shift
        case delete
        /// The key that turns to that page: 123, ABC, or #+=.
        case page(Page)
        /// Shows the pad, the big pill alone; only with Full Access.
        case pad
        case globe, space, returnKey
    }

    /// The three rows above the space bar.
    static func rows(_ page: Page) -> [[Key]] {
        let chars = { (line: String) in line.map { Key.character(String($0)) } }
        let punctuation = chars(".,?!'")
        switch page {
        case .letters:
            return [chars("qwertyuiop"), chars("asdfghjkl"), [.shift] + chars("zxcvbnm") + [.delete]]
        case .numbers:
            return [chars("1234567890"), chars("-/:;()$&@\""), [.page(.symbols)] + punctuation + [.delete]]
        case .symbols:
            return [chars("[]{}#%^*+="), chars("_\\|~<>€£¥•"), [.page(.numbers)] + punctuation + [.delete]]
        }
    }

    /// The bottom row: the page key, the globe when iOS asks for one, the
    /// pad key when the pad can work, space, and return.
    static func bottom(_ page: Page, globe: Bool, pad: Bool) -> [Key] {
        [.page(page == .letters ? .numbers : .letters)] + (globe ? [.globe] : []) + (pad ? [.pad] : []) + [.space, .returnKey]
    }

    /// How wide each key is, where a letter is 1 and a row holds 10.
    static func units(_ key: Key, page: Page) -> CGFloat {
        switch key {
        // The punctuation beside 123 and #+= is wider, as on iOS's own.
        case .character(let c): page != .letters && ".,?!'".contains(c) ? 1.4 : 1
        case .shift, .delete: 1.4
        // 123 sits in the bottom row on letters, and beside the punctuation
        // on symbols, as #+= does on numbers.
        case .page(.numbers): page == .letters ? 1.25 : 1.4
        case .page(.symbols): 1.4
        case .page(.letters), .globe, .pad: 1.25
        case .returnKey: 2.25
        case .space: 0
        }
    }

    /// What a character key types: a capital while shift is on.
    static func typed(_ character: String, page: Page, shift: Shift) -> String {
        page == .letters && shift != .off ? character.uppercased() : character
    }

    /// Shift after a character: one capital, then off, unless locked.
    static func afterTyping(_ shift: Shift) -> Shift {
        shift == .once ? .off : shift
    }

    /// Shift after a tap on it: a quick second tap locks capitals, as on
    /// iOS's own keyboard, even when a sentence's start had shift on before
    /// the first tap; a tap on a locked or set shift lets it go.
    static func tapShift(_ shift: Shift, quickSecondTap: Bool) -> Shift {
        if quickSecondTap { return .locked }
        return shift == .off ? .once : .off
    }

    /// The most time between two taps on shift that locks capitals, and
    /// between two spaces that makes a period.
    static let quickTap: TimeInterval = 0.35
    static let doubleSpace: TimeInterval = 0.8

    /// Whether the next letter is a capital, from the text before the
    /// cursor and what the field asks for. Nil means the app would not say
    /// what is before the cursor, so no capital is guessed; an empty field
    /// comes as "".
    static func capitalizes(before: String?, type: UITextAutocapitalizationType) -> Bool {
        guard let before else { return type == .allCharacters }
        switch type {
        case .none: return false
        case .allCharacters: return true
        case .words:
            guard let last = before.last else { return true }
            return last.isWhitespace
        case .sentences:
            if before.last?.isNewline == true { return true }
            let words = before.reversed().drop { $0 == " " }
            guard let end = words.first else { return true }
            let spaced = words.count < before.count
            return spaced && ".!?".contains(end)
        @unknown default: return false
        }
    }

    /// Whether a space now, right after one, makes a period: the space
    /// before the cursor ends a word, as on iOS's own keyboard.
    static func makesPeriod(before: String?) -> Bool {
        guard let before, before.last == " " else { return false }
        let word = before.dropLast().last
        return word?.isLetter == true || word?.isNumber == true
    }

    /// The page a field opens on: numbers for number fields.
    static func startPage(_ type: UIKeyboardType?) -> Page {
        switch type {
        case .numberPad, .decimalPad, .numbersAndPunctuation, .asciiCapableNumberPad: .numbers
        default: .letters
        }
    }

    /// Each key's frame in a keys area: three rows centered, then the
    /// bottom row, where space takes what is left. Each frame is the key's
    /// whole cell, gaps included, so a tap between keys still lands.
    static func frames(_ page: Page, globe: Bool, pad: Bool, returnWidth: CGFloat, in bounds: CGRect) -> [(Key, CGRect)] {
        let lines = rows(page) + [bottom(page, globe: globe, pad: pad)]
        let rowHeight = bounds.height / CGFloat(lines.count)
        let unit = bounds.width / 10
        var out: [(Key, CGRect)] = []
        for (index, line) in lines.enumerated() {
            let y = bounds.minY + CGFloat(index) * rowHeight
            if index == lines.count - 1 {
                // iOS lays the keyboard out once before it has a width; with
                // no width there is nothing to divide by, and a frame that is
                // not a number stops the keyboard from opening (build 639).
                let returnUnits = max(units(.returnKey, page: page), unit > 0 ? returnWidth / unit : 0)
                let fixed = line.filter { $0 != .space }.reduce(CGFloat(0)) { $0 + ($1 == .returnKey ? returnUnits : units($1, page: page)) }
                var x = bounds.minX
                for key in line {
                    let width = (key == .space ? max(0, 10 - fixed) : key == .returnKey ? returnUnits : units(key, page: page)) * unit
                    out.append((key, CGRect(x: x, y: y, width: width, height: rowHeight)))
                    x += width
                }
            } else {
                let total = line.reduce(CGFloat(0)) { $0 + units($1, page: page) }
                var x = bounds.minX + (10 - total) / 2 * unit
                for key in line {
                    let width = units(key, page: page) * unit
                    out.append((key, CGRect(x: x, y: y, width: width, height: rowHeight)))
                    x += width
                }
            }
        }
        return out
    }

    /// Where each key takes a tap: its cell, with the first and last key
    /// of a row that does not fill the width stretched to the edges, so a
    /// tap beside the a or the l still lands. The drawn key stays in its
    /// cell.
    static func touchFrames(_ cells: [(Key, CGRect)], in bounds: CGRect) -> [CGRect] {
        var out = cells.map(\.1)
        let rows = Dictionary(grouping: out.indices) { out[$0].minY }
        for indices in rows.values {
            guard let first = indices.min(), let last = indices.max() else { continue }
            out[first] = CGRect(x: bounds.minX, y: out[first].minY, width: out[first].maxX - bounds.minX, height: out[first].height)
            out[last] = CGRect(x: out[last].minX, y: out[last].minY, width: bounds.maxX - out[last].minX, height: out[last].height)
        }
        return out
    }

    /// The words VoiceOver reads for a key.
    static func label(_ key: Key, page: Page, shift: Shift, returnTitle: String) -> String {
        switch key {
        case .character(let c): typed(c, page: page, shift: shift)
        case .shift: shift == .locked ? "Caps lock" : "Shift"
        case .delete: "Delete"
        case .page(.letters): "Letters"
        case .page(.numbers): "Numbers"
        case .page(.symbols): "More symbols"
        case .pad: padKeyLabel
        case .globe: "Next keyboard"
        case .space: "Space"
        case .returnKey: returnTitle
        }
    }

    /// The words on a key, or nil for a key drawn as a symbol.
    static func title(_ key: Key, page: Page, shift: Shift, returnTitle: String) -> String? {
        switch key {
        case .character(let c): typed(c, page: page, shift: shift)
        case .page(.letters): "ABC"
        case .page(.numbers): "123"
        case .page(.symbols): "#+="
        case .space: "space"
        case .returnKey: returnTitle
        case .shift, .delete, .globe, .pad: nil
        }
    }

    /// The symbol on a key drawn as one.
    static func symbol(_ key: Key, shift: Shift) -> String? {
        switch key {
        case .shift: shift == .locked ? "capslock.fill" : shift == .once ? "shift.fill" : "shift"
        case .delete: "delete.left"
        case .globe: "globe"
        case .pad: "capsule"
        default: nil
        }
    }
}
