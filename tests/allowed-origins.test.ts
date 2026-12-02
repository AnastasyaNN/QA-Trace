import {describe, it, expect} from 'vitest'
import {AllowedOrigins} from '../src/lib/allowed-origins'

describe('AllowedOrigins.parseEntry', () => {
    it.each([
        ['https://stand-app*', 'https://stand-app*'],
        ['  HTTPS://Stand-App*/x/*?q=1#h ', 'https://stand-app*'],
        ['https://*.corp.com', 'https://*.corp.com'],
        ['https://*-app.corp.com', 'https://*-app.corp.com'],
        ['https://stand-app*:443', 'https://stand-app*:443'],
        ['http://stand-app*:80', 'http://stand-app*:80'],
        ['https://stand-app*:08443', 'https://stand-app*:8443'],
        ['https://stand-app*:', 'https://stand-app*'],
        ['https://*.co.uk', 'https://*.co.uk'],
        ['https://sta*', 'https://sta*'],
        ['https://stand-app1:443', 'https://stand-app1'],
        ['https://stand-app1/*', 'https://stand-app1'],
        ['https:/stand-app*', 'https://stand-app*'],
        ['https:stand-app*', 'https://stand-app*'],
        ['https:\\\\stand-app*:8443', 'https://stand-app*:8443'],
        ['https://user:p*ss@example.com', 'https://example.com'],
        ['https://user@stand*', 'https://stand*'],
    ])('accepts %s as %s', (input, entry) => {
        expect(AllowedOrigins.parseEntry(input)).toEqual({entry})
    })

    it.each([
        ['https://*', 'too-wide'],
        ['https://*.com', 'too-wide'],
        ['https://a*', 'too-wide'],
        ['https://*corp.com', 'too-wide'],
        ['https://st*a*', 'multiple-stars'],
        ['*://stand*', 'multiple-stars'],
        ['*://stand', 'star-outside-host'],
        ['https://stand-app1:*', 'star-outside-host'],
        ['ftp://stand*', 'protocol'],
        ['ftp://stand', 'protocol'],
        ['stand-app*', 'invalid'],
        ['https://st_and*', 'invalid'],
        ['https://*..corp.com', 'invalid'],
        ['https://stand-app*.', 'invalid'],
        ['https://.stand-app*', 'invalid'],
        ['https://stand*:99999', 'invalid'],
        ['https://stand*:0', 'invalid'],
        ['not a url', 'invalid'],
    ])('rejects %s as %s', (input, error) => {
        expect(AllowedOrigins.parseEntry(input)).toEqual({error})
    })
})

describe('AllowedOrigins.findEntry', () => {
    it.each([
        ['https://stand-app1', ['https://stand-app*'], 'https://stand-app*'],
        ['https://stand-app1.other.net:8443', ['https://stand-app*'], 'https://stand-app*'],
        ['https://stand-app', ['https://stand-app*'], 'https://stand-app*'],
        ['https://stand-app1:8443', ['https://stand-app*:443'], null],
        ['https://stand-app1', ['https://stand-app*:443'], 'https://stand-app*:443'],
        ['http://stand-app1', ['http://stand-app*:80'], 'http://stand-app*:80'],
        ['https://stand-app1:8443', ['https://stand-app*:8443'], 'https://stand-app*:8443'],
        ['http://stand-app1', ['https://stand-app*'], null],
        ['https://corp.com', ['https://*.corp.com'], null],
        ['https://a.b.corp.com', ['https://*.corp.com'], 'https://*.corp.com'],
        ['https://example.com', ['https://stand-app*'], null],
        ['https://stand-app1', ['https://stand-app1'], 'https://stand-app1'],
        ['https://stand-app1:8443', ['https://stand-app1'], null],
        ['https://stand-app1', [], null],
    ])('page %s with %j matches %s', (page, entries, expected) => {
        expect(AllowedOrigins.findEntry(page, entries)).toBe(expected)
    })

    it('picks the most specific row, then list order', () => {
        const entries = ['https://stand-app*', 'https://stand-app7', 'https://*-app7.corp.com']
        expect(AllowedOrigins.findEntry('https://stand-app7', entries)).toBe('https://stand-app7')
        expect(AllowedOrigins.findEntry('https://stand-app3:8443', entries)).toBe('https://stand-app*')
        expect(AllowedOrigins.findEntry('https://stand-app7.corp.com', entries)).toBe('https://*-app7.corp.com')
        expect(AllowedOrigins.findEntry('https://example.com', entries)).toBeNull()
        const page = 'https://stand-app1.corp.com'
        expect(AllowedOrigins.findEntry(page, ['https://stand-app*', 'https://*.corp.com'])).toBe('https://stand-app*')
        expect(AllowedOrigins.findEntry(page, ['https://*.corp.com', 'https://stand-app*'])).toBe('https://*.corp.com')
    })

    it('prefers an exact row listed after a wildcard', () => {
        expect(AllowedOrigins.findEntry('https://stand-app7', ['https://stand-app*', 'https://stand-app7'])).toBe('https://stand-app7')
    })

    it('normalises raw rows before matching', () => {
        expect(AllowedOrigins.findEntry('https://stand-app1', ['HTTPS://Stand-App*/'])).toBe('https://stand-app*')
        expect(AllowedOrigins.isOriginAllowed('https://stand-app1', ['https://*'])).toBe(false)
    })
})

describe('AllowedOrigins.normalizeAllowedUrls', () => {
    it('drops invalid rows, de-duplicates and keeps order', () => {
        expect(AllowedOrigins.normalizeAllowedUrls([
            'https://stand-app*/',
            'https://*',
            'https://stand-app1',
            'https://stand-app*',
            'https://stand-app1/path',
        ])).toEqual(['https://stand-app*', 'https://stand-app1'])
    })
})
