import {AllowedEntryParseResult} from "./types";

const SCHEME = /^([^:/?#\\]*):[/\\]*/
const AUTHORITY_END = /[/\\?#]/
const WILDCARD_HOST = /^[a-z0-9.-]*\*[a-z0-9.-]*$/
const EMPTY_LABEL = /^\.|\.\.|\.$/
const PORT = /^\d+$/
const MAX_PORT = 65535
const MIN_WILDCARD_PREFIX = 3
const MIN_WILDCARD_SUFFIX_LABELS = 2

interface OriginParts {
    scheme: string | null
    host: string
    port: string
}

export class AllowedOrigins {
    static normalizeAllowedUrls(urls: string[] | undefined): string[] {
        if (!urls?.length)
            return []
        const seen = new Set<string>()
        const out: string[] = []
        for (const entry of urls) {
            const parsed = AllowedOrigins.parseEntry(entry)
            if ('entry' in parsed && !seen.has(parsed.entry)) {
                seen.add(parsed.entry)
                out.push(parsed.entry)
            }
        }
        return out
    }

    static isOriginAllowed(pageOrigin: string, allowedUrls: string[]): boolean {
        return AllowedOrigins.findEntry(pageOrigin, allowedUrls) !== null
    }

    static findEntry(pageOrigin: string, allowedUrls: string[]): string | null {
        let page: URL
        try {
            page = new URL(pageOrigin)
        } catch {
            return null
        }
        const pagePort = page.port || (page.protocol === 'https:' ? '443' : '80')
        let best: string | null = null
        let bestLiteralLength = -1
        for (const raw of allowedUrls) {
            const parsed = AllowedOrigins.parseEntry(raw)
            if (!('entry' in parsed))
                continue
            if (parsed.entry === page.origin)
                return parsed.entry
            const literalLength = AllowedOrigins.wildcardMatchLength(parsed.entry, page, pagePort)
            if (literalLength > bestLiteralLength) {
                best = parsed.entry
                bestLiteralLength = literalLength
            }
        }
        return best
    }

    static parseEntry(entry: string): AllowedEntryParseResult {
        const trimmed = entry.trim()
        const parts = AllowedOrigins.splitOrigin(trimmed)
        if (AllowedOrigins.countStars(parts))
            return AllowedOrigins.parseWildcardEntry(parts)
        try {
            const u = new URL(trimmed)
            if (u.protocol !== 'http:' && u.protocol !== 'https:')
                return {error: 'protocol'}
            return {entry: u.origin}
        } catch {
            return {error: 'invalid'}
        }
    }

    private static parseWildcardEntry(parts: OriginParts): AllowedEntryParseResult {
        if (AllowedOrigins.countStars(parts) > 1)
            return {error: 'multiple-stars'}
        if (parts.scheme === null)
            return {error: 'invalid'}
        const scheme = parts.scheme.toLowerCase()
        const host = parts.host.toLowerCase()
        if (scheme.includes('*') || parts.port.includes('*'))
            return {error: 'star-outside-host'}
        if (scheme !== 'http' && scheme !== 'https')
            return {error: 'protocol'}
        if (!WILDCARD_HOST.test(host) || EMPTY_LABEL.test(host) || !AllowedOrigins.isValidPort(parts.port))
            return {error: 'invalid'}
        const [prefix, suffix] = host.split('*')
        if (AllowedOrigins.isTooWide(prefix, suffix))
            return {error: 'too-wide'}
        const port = parts.port ? `:${Number(parts.port)}` : ''
        return {entry: `${scheme}://${host}${port}`}
    }

    private static wildcardMatchLength(entry: string, page: URL, pagePort: string): number {
        const parts = AllowedOrigins.splitOrigin(entry)
        if (!parts.host.includes('*') || `${parts.scheme}:` !== page.protocol)
            return -1
        if (parts.port && parts.port !== pagePort)
            return -1
        const [prefix, suffix] = parts.host.split('*')
        const host = page.hostname
        const literalLength = prefix.length + suffix.length
        return host.length >= literalLength && host.startsWith(prefix) && host.endsWith(suffix)
            ? literalLength
            : -1
    }

    private static splitOrigin(text: string): OriginParts {
        const scheme = SCHEME.exec(text)
        const rest = scheme ? text.slice(scheme[0].length) : text
        const authorityEnd = rest.search(AUTHORITY_END)
        const authority = authorityEnd < 0 ? rest : rest.slice(0, authorityEnd)
        const hostAndPort = authority.slice(authority.lastIndexOf('@') + 1)
        const portStart = hostAndPort.indexOf(':')
        return {
            scheme: scheme ? scheme[1] : null,
            host: portStart < 0 ? hostAndPort : hostAndPort.slice(0, portStart),
            port: portStart < 0 ? '' : hostAndPort.slice(portStart + 1),
        }
    }

    private static countStars(parts: OriginParts): number {
        return `${parts.scheme ?? ''}${parts.host}${parts.port}`.split('*').length - 1
    }

    private static isValidPort(port: string): boolean {
        return !port || (PORT.test(port) && Number(port) >= 1 && Number(port) <= MAX_PORT)
    }

    private static isTooWide(prefix: string, suffix: string): boolean {
        const firstDot = suffix.indexOf('.')
        const fullLabels = firstDot < 0 ? [] : suffix.slice(firstDot + 1).split('.')
        return prefix.length < MIN_WILDCARD_PREFIX && fullLabels.length < MIN_WILDCARD_SUFFIX_LABELS
    }
}
