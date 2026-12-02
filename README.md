# QA Trace

A browser extension that tracks user actions and runtime errors during exploratory testing, then generates structured prompts to produce bug reports, step-by-step documentation, and full session reports via an LLM or webhook.

Available for **Google Chrome 114+** (Manifest V3), **Mozilla Firefox 142+** (Manifest V3), and **Yandex Browser** (Chromium-based, uses the Chrome build).

## Features

### User Action Tracking

- Captures **click**, **double-click**, **input**, **change**, **tab open**, and **tab reload** events.
- Records element tag, CSS selector, entered value (passwords are masked), closest label text, timestamp, and tab context.
- Deduplicates repeated actions on the same element.
- Configurable storage limits for actions, errors, network requests, and text length.

### Error Detection

- **Console errors** - intercepts `window.onerror` and unhandled promise rejections.
- **Network errors** - patches `fetch` and `XMLHttpRequest` to capture failed HTTP requests with status, headers, and response body.
- **UI errors** - watches the DOM via `MutationObserver` for elements matching configurable CSS selectors (default: `div[id^="__error"]`).
- Error monitoring can be disabled per URL - useful when a site produces noise you don't need, while still tracking user actions.
- Displays in-page toast notifications when errors are detected.
- Automatically captures a screenshot for UI errors and can be copied from the popup.
- Console and network error data is stored and can be copied in **JSON format** from the popup.

### Network Request Tracking

- Optionally records all **`fetch` and `XMLHttpRequest`** requests for a URL - not just failures - by enabling **Track all fetch/XHR requests** per URL. Resource loads issued by the browser itself (the document, `<script>`/`<link>`/`<img>`, fonts) are not captured, since they don't go through `fetch`/`XHR`.
- Captures method, URL, status, request/response headers, and bodies, with the same sensitive-data redaction applied to network errors.
- Stored separately from errors, with a **configurable limit** (default: 150 most recent requests).
- Shown in the popup under **Latest Network Requests**. Each request has **Copy** (JSON) and **Open in new tab** (detail view) buttons, and the whole block can be exported with **Download all** as a `.txt` file.

### Privacy and Security

- Tracking runs **only** on origins matching an entry in **Allowed URLs**: an exact origin, or a host pattern with one `*` (`https://stand-app*` matches any host starting with `stand-app`, on any domain and any port).
- URL query strings are stripped before storage by default (prevents storing session tokens). Hash route paths (`#/orders/42`) are kept so the page stays identifiable; any query or credentials inside the fragment are removed.
- The URL origin (protocol and host) is stripped before data leaves the browser by default - from tab and action URLs, error messages and stacks in generated prompts, and additionally from headers and bodies in webhook payloads (prompts omit headers and bodies altogether).
- Sensitive HTTP headers (`Authorization`, `Cookie`, API keys, tokens) are automatically redacted from network error and tracked-request payloads.
- Sensitive fields in request/response bodies are redacted.
- API keys and webhook passwords are encrypted with a user-provided passphrase using **AES-256-GCM** with **PBKDF2** key derivation (600,000 iterations). The passphrase is never stored.
- All data is stored locally in extension storage. No remote transmission occurs unless the user explicitly enables and triggers an integration.
- Collected data auto-expires after 12 hours.
- Tracked data is capped at 9.5 MB. When the cap or the browser quota is reached, the oldest data is trimmed automatically and the tracked page shows an in-page warning. The popup shows storage usage with a per-category breakdown.
- [Privacy Policy](docs/privacy-policy.md)

### Prompt Generation Modes

| Mode | Purpose |
|---|---|
| **Steps to Reproduce** | Concise step-by-step instructions for reproducing issues - optimized for bug tickets |
| **Document Steps** | Neutral step documentation from actions only (no errors) - for process documentation |
| **Full Report** | Comprehensive timeline with all actions and errors - for exploratory testing session reports |

### Scope Controls

- Include data from **all tabs** or select specific tracked tabs.
- Choose the **action to start from** and search across actions (Steps/Document modes), or a **time window** (Full Report mode).
- Mark individual errors as **expected** to exclude them from generated prompts.
- Add a free-text **unexpected behavior** description, even when no technical errors were captured.

### Integrations (Optional)

All integrations are disabled by default.

- **LLM Integration** - Send generated prompts directly to OpenAI, DeepSeek, or a custom OpenAI-compatible endpoint. The response is parsed into a structured `{ summary, description }` format.
- **Webhook Integration** - Send the prompt payload (with raw actions/errors data) to any HTTP endpoint, with optional Basic Auth.
- **Copy to Clipboard** - Always available. Generate the prompt and copy it manually.

### Internationalization

- Supported languages: **English**, **Russian**.
- LLM prompt templates are generated in the configured output language.

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) >= 22.12.0
- npm (included with Node.js)

### Install Dependencies

```bash
npm install
```

### Development

Start the Vite dev server with hot reload:

```bash
npm run dev
```

### Production Build

Build for both browsers:

```bash
npm run build
```

Or build for a specific browser:

```bash
npm run build:chromium   # outputs to dist/
npm run build:firefox    # outputs to dist-firefox/
```

### Load the Extension

#### Chrome / Chromium

1. Navigate to `chrome://extensions/`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/` directory.

#### Firefox

1. Navigate to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on**.
3. Select any file inside the `dist-firefox/` directory (e.g., `manifest.json`).

Firefox removes temporary Add-ons once the browser is closed.

Firefox grants site access at install and lets you revoke it per site. If nothing is tracked, open `about:addons` → QA Trace → **Permissions** and make sure access to websites is allowed.

#### Yandex Browser

1. Navigate to `browser://extensions/`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/` directory.

## Tech Stack

- **TypeScript** - strict mode, ES2020 target
- **Vite** - build tooling with [vite-plugin-web-extension](https://github.com/nicolo-ribaudo/vite-plugin-web-extension) for cross-browser manifest handling
- **WebExtension Polyfill** - unified browser API across Chrome and Firefox

## Configuration

On first install, the extension opens the configuration page. You can reopen it at any time from the popup.

| Setting | Description |
|---|---|
| **Allowed URLs** | Origins or `*` host patterns where tracking is active (required); when several entries match a page, the most specific one supplies its options. Per URL, error monitoring can be disabled and full fetch/XHR request tracking can be enabled |
| **Error Monitoring** | Toggle network, console, and UI error detection |
| **Language** | Output language for LLM prompts (auto / English / Russian) |
| **Integrations** | LLM (OpenAI / DeepSeek / custom) or webhook, with encrypted credentials |
| **Ticket Example** | Example summary and description to guide LLM output format |
| **Documentation Example** | Example title and steps to guide documentation output |
| **Limits** | Max stored actions, errors, network requests, and text length per field |
| **Network bodies** | Store full request/response bodies instead of the default truncation (sensitive fields are still redacted) |
| **URL Redaction** | Strip query strings from stored URLs (hash route paths are kept) |
| **Origin Redaction** | Strip origin (protocol and host) from URLs in generated prompts and webhook payloads |

## Documentation

- [QA Use Cases and Workflows](docs/qa-use-cases.md) - practical guide for QA engineers

## Contributing

Contributions are welcome. Please open an issue to discuss proposed changes before submitting a pull request.

1. Fork the repository.
2. Create a feature branch from `main`.
3. Make your changes.
4. Run `npm run build` to verify the build succeeds for both browsers.
5. Submit a pull request.

## License

This project is licensed under the [AGPL-3.0 license](LICENSE).

Copyright Anastasia Nesterova
