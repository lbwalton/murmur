// SPDX-License-Identifier: GPL-3.0-only
import CoreGraphics
import Foundation
import Testing
import UIKit
@testable import murmur

/// The murmur keyboard's letters (IOS-034, App Review 4.4.1): it types
/// characters with or without Full Access, opens on letters, and keeps the
/// pad as a choice.
@Suite struct TypingTests {
    /// Letters until you pick the pad, and letters without Full Access
    /// whatever you picked, since the pad cannot dictate without it.
    @Test func lettersUnlessYouPickThePadWithFullAccess() throws {
        let defaults = try #require(UserDefaults(suiteName: "murmur.typing.\(UUID().uuidString)"))
        #expect(Typing.Mode.load(from: defaults) == .letters)
        Typing.Mode.pad.save(to: defaults)
        #expect(Typing.Mode.load(from: defaults) == .pad)
        #expect(Typing.shown(.pad, fullAccess: true) == .pad)
        #expect(Typing.shown(.pad, fullAccess: false) == .letters)
        #expect(Typing.shown(.letters, fullAccess: true) == .letters)
    }

    /// Every page has the whole alphabet or the digits, shift or the page
    /// keys, and delete; the bottom row has space and return, and the
    /// globe only when iOS asks for it.
    @Test func everyPageTypes() {
        let letters = Typing.rows(.letters).flatMap { $0 }
        for c in "abcdefghijklmnopqrstuvwxyz" { #expect(letters.contains(.character(String(c)))) }
        #expect(letters.contains(.shift) && letters.contains(.delete))
        let numbers = Typing.rows(.numbers).flatMap { $0 }
        for c in "0123456789.,?!'" { #expect(numbers.contains(.character(String(c)))) }
        #expect(numbers.contains(.page(.symbols)) && numbers.contains(.delete))
        let symbols = Typing.rows(.symbols).flatMap { $0 }
        #expect(symbols.contains(.page(.numbers)) && symbols.contains(.delete))
        #expect(Typing.bottom(.letters, globe: true, pad: true) == [.page(.numbers), .globe, .pad, .space, .returnKey])
        #expect(Typing.bottom(.numbers, globe: false, pad: false) == [.page(.letters), .space, .returnKey])
    }

    @Test func shiftMakesOneCapitalAndTwoQuickTapsLockIt() {
        #expect(Typing.typed("a", page: .letters, shift: .once) == "A")
        #expect(Typing.typed("a", page: .letters, shift: .off) == "a")
        #expect(Typing.typed("1", page: .numbers, shift: .once) == "1")
        #expect(Typing.afterTyping(.once) == .off)
        #expect(Typing.afterTyping(.locked) == .locked)
        #expect(Typing.tapShift(.off, quickSecondTap: false) == .once)
        #expect(Typing.tapShift(.once, quickSecondTap: true) == .locked)
        // At a sentence's start shift is already on: the first tap lets it
        // go, and the quick second still locks capitals (review finding).
        #expect(Typing.tapShift(.off, quickSecondTap: true) == .locked)
        #expect(Typing.tapShift(.once, quickSecondTap: false) == .off)
        #expect(Typing.tapShift(.locked, quickSecondTap: false) == .off)
    }

    /// A capital to start a sentence, as the field asks.
    @Test func capitalsStartASentence() {
        // Nil: the app would not say what is before the cursor, so no
        // capital is guessed, or every letter would be one.
        #expect(!Typing.capitalizes(before: nil, type: .sentences))
        #expect(!Typing.capitalizes(before: nil, type: .words))
        #expect(Typing.capitalizes(before: "", type: .sentences))
        #expect(Typing.capitalizes(before: "Hi there. ", type: .sentences))
        #expect(Typing.capitalizes(before: "Really? ", type: .sentences))
        #expect(Typing.capitalizes(before: "Line one\n", type: .sentences))
        #expect(!Typing.capitalizes(before: "Hi there", type: .sentences))
        #expect(!Typing.capitalizes(before: "Hi there.", type: .sentences))
        #expect(!Typing.capitalizes(before: "Hi there ", type: .sentences))
        #expect(Typing.capitalizes(before: "two ", type: .words))
        #expect(!Typing.capitalizes(before: "two", type: .words))
        #expect(!Typing.capitalizes(before: "", type: .none))
        #expect(Typing.capitalizes(before: "abc", type: .allCharacters))
    }

    /// Two spaces after a word make a period, and never after a space or
    /// a period.
    @Test func twoSpacesAfterAWordMakeAPeriod() {
        #expect(Typing.makesPeriod(before: "Hello "))
        #expect(Typing.makesPeriod(before: "at 5 "))
        #expect(!Typing.makesPeriod(before: "Hello"))
        #expect(!Typing.makesPeriod(before: "Hello. "))
        #expect(!Typing.makesPeriod(before: "Hello  "))
        #expect(!Typing.makesPeriod(before: " "))
        #expect(!Typing.makesPeriod(before: nil))
    }

    @Test func numberFieldsOpenOnNumbers() {
        #expect(Typing.startPage(.numberPad) == .numbers)
        #expect(Typing.startPage(.decimalPad) == .numbers)
        #expect(Typing.startPage(.default) == .letters)
        #expect(Typing.startPage(nil) == .letters)
    }

    /// Every key gets a cell inside the keys area, none over another, each
    /// row filling its share of the height, at a phone's width and an
    /// iPad's, with the globe and without, and with a long return key.
    @Test(arguments: [CGFloat(375), 820])
    func keysTileTheArea(width: CGFloat) {
        let bounds = CGRect(x: 0, y: 0, width: width, height: 212)
        for page in [Typing.Page.letters, .numbers, .symbols] {
            for (globe, pad) in [(true, true), (true, false), (false, true), (false, false)] {
                for returnWidth in [CGFloat(60), 130] {
                    let frames = Typing.frames(page, globe: globe, pad: pad, returnWidth: returnWidth, in: bounds)
                    #expect(frames.count == Typing.rows(page).flatMap { $0 }.count + Typing.bottom(page, globe: globe, pad: pad).count)
                    for (index, (key, frame)) in frames.enumerated() {
                        #expect(bounds.insetBy(dx: -0.5, dy: -0.5).contains(frame), "\(key) at \(frame) on \(page)")
                        #expect(frame.height >= 44, "\(key) is \(frame.height) tall")
                        #expect(frame.width >= 30, "\(key) is \(frame.width) wide on \(page) at \(width)")
                        for (other, otherFrame) in frames.dropFirst(index + 1) {
                            #expect(!frame.insetBy(dx: 0.5, dy: 0.5).intersects(otherFrame), "\(key) overlaps \(other)")
                        }
                    }
                    // The bottom row reaches both edges, space taking what is left.
                    let bottom = frames.suffix(Typing.bottom(page, globe: globe, pad: pad).count)
                    #expect(abs((bottom.first?.1.minX ?? 9) - 0) < 0.5)
                    #expect(abs((bottom.last?.1.maxX ?? 0) - width) < 0.5)
                    // Every row takes a tap from edge to edge, the a and the
                    // l included, and the stretched cells still never overlap.
                    let touches = Typing.touchFrames(frames, in: bounds)
                    for (index, touch) in touches.enumerated() {
                        #expect(touch.contains(frames[index].1.insetBy(dx: 0.5, dy: 0.5)))
                        for other in touches.dropFirst(index + 1) {
                            #expect(!touch.insetBy(dx: 0.5, dy: 0.5).intersects(other))
                        }
                    }
                    for row in Dictionary(grouping: touches, by: \.minY).values {
                        #expect(abs((row.map(\.minX).min() ?? 9) - 0) < 0.5)
                        #expect(abs((row.map(\.maxX).max() ?? 0) - width) < 0.5)
                    }
                }
            }
        }
    }

    /// Before iOS gives the keyboard its size, every frame is still a
    /// number: a frame that is not one stops the keyboard from opening.
    @Test func noSizeYetStillMakesNumbers() {
        let sizes = [CGRect.zero, CGRect(x: 0, y: 0, width: 0, height: 212), CGRect(x: 0, y: 0, width: 375, height: 0)]
        for bounds in sizes {
            for page in [Typing.Page.letters, .numbers, .symbols] {
                let cells = Typing.frames(page, globe: true, pad: true, returnWidth: 60, in: bounds)
                for frame in cells.map(\.1) + Typing.touchFrames(cells, in: bounds) {
                    let finite = [frame.origin.x, frame.origin.y, frame.size.width, frame.size.height].allSatisfy { $0.isFinite }
                    #expect(finite, "\(frame) in \(bounds)")
                }
            }
        }
    }

    @Test func keysSayWhatTheyAre() {
        #expect(Typing.label(.character("a"), page: .letters, shift: .once, returnTitle: "Send") == "A")
        #expect(Typing.label(.shift, page: .letters, shift: .locked, returnTitle: "Send") == "Caps lock")
        #expect(Typing.label(.returnKey, page: .letters, shift: .off, returnTitle: "Send") == "Send")
        #expect(Typing.label(.globe, page: .letters, shift: .off, returnTitle: "Send") == "Next keyboard")
        #expect(Typing.title(.page(.numbers), page: .letters, shift: .off, returnTitle: "Send") == "123")
        #expect(Typing.symbol(.shift, shift: .locked) == "capslock.fill")
        #expect(Typing.label(.pad, page: .letters, shift: .off, returnTitle: "Send") == Typing.padKeyLabel)
    }

    /// The bar's line drops the pointer to Insert last, which sits beside it.
    @Test func theBarLineIsShortBesideInsertLast() {
        #expect(Typing.barLine(Pad.selectionMoved) == "The selection changed, so nothing was replaced.")
        #expect(Typing.barLine(Pad.idleHint) == Pad.idleHint)
    }

    @Test func theLinesFollowTheWritingRules() {
        for line in [Typing.fullAccessLine, Typing.padKeyLabel, Typing.lettersKeyLabel] {
            #expect(!line.contains("Murmur"))
            #expect(!line.contains("\u{2014}") && !line.contains(" - ") && !line.contains("--"))
        }
        #expect(Typing.fullAccessLine.contains("Allow Full Access"))
    }
}
