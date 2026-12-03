import {describe, it, expect, vi} from 'vitest'
import {DataFilter} from '../src/popup/popup-data-filter'
import {PopupFormat} from '../src/popup/popup-format'
import {TabInfo} from '../src/lib/types'

vi.mock('webextension-polyfill', () => ({}))

const item = (name: string, id: TabInfo['id']) => ({name, tabInfo: {id, url: undefined, title: undefined}})

const a1 = item('a1', 12)
const b1 = item('b1', 7)
const a2 = item('a2', 12)
const b2 = item('b2', 7)
const noTab = item('noTab', undefined)
const mixed = [a1, b1, a2, b2, noTab]

describe('DataFilter.scopeToTab', () => {
    it('keeps only the current tab items, in stored order', () => {
        expect(DataFilter.scopeToTab(mixed, 12, false)).toEqual([a1, a2])
    })

    it('returns nothing when no item belongs to the current tab', () => {
        expect(DataFilter.scopeToTab(mixed, 40, false)).toEqual([])
    })

    it('returns nothing when the current tab is unknown', () => {
        expect(DataFilter.scopeToTab(mixed, null, false)).toEqual([])
    })

    it('excludes an item without a tab id unless all tabs are shown', () => {
        expect(DataFilter.scopeToTab([noTab], 12, false)).toEqual([])
        expect(DataFilter.scopeToTab([noTab], 12, true)).toEqual([noTab])
    })

    it('matches a tab id stored as a string', () => {
        const stored = item('s', '12')
        expect(DataFilter.scopeToTab([stored, b1], 12, false)).toEqual([stored])
    })

    it('returns every item when all tabs are shown, even with an unknown current tab', () => {
        expect(DataFilter.scopeToTab(mixed, 12, true)).toEqual(mixed)
        expect(DataFilter.scopeToTab(mixed, null, true)).toEqual(mixed)
    })

    it('takes the latest-5 cut after the filter', () => {
        const others = Array.from({length: 20}, (_, i) => item(`o${i}`, 7))
        const own = Array.from({length: 6}, (_, i) => item(`t${i}`, 12))
        expect(DataFilter.scopeToTab([...others, ...own], 12, false).slice(0, 5)).toEqual(own.slice(0, 5))
    })

    it('handles an empty list', () => {
        expect(DataFilter.scopeToTab([], 12, false)).toEqual([])
    })
})

describe('PopupFormat.formatScopedCount', () => {
    it.each([
        [5, 37, false, '5/37'],
        [0, 37, false, '0/37'],
        [0, 0, false, '0/0'],
        [5, 37, true, '37'],
        [0, 0, true, '0'],
    ])('formats %i of %i (all tabs: %s) as %s', (scoped, total, showAllTabs, expected) => {
        expect(PopupFormat.formatScopedCount(scoped, total, showAllTabs)).toBe(expected)
    })
})
