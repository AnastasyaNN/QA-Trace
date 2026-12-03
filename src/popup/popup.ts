import * as browser from "webextension-polyfill";
import {StorageManager} from "../lib/storage";
import {STORAGE_NOTICE_PERCENT, STORAGE_WARNING_PERCENT, formatBytes} from "../lib/storage-limits";
import {ExtensionConfigurationManager} from "../lib/integrations";
import {ScreenshotUtils} from "../lib/screenshots";
import {ErrorPromptUtils} from "../lib/error-prompt";
import {ClipboardUtils} from "../lib/clipboard";
import {IconName, IconUtils} from "../lib/icons";
import {I18nUtils} from "../lib/i18n";
import {PopupDOM, PopupContext, PopupElementId} from "./popup-context";
import {PassphraseModal} from "./popup-passphrase-modal";
import {PopupNavigation} from "./popup-navigation";
import {PromptConfirmation} from "./popup-prompt-confirmation";
import {
    ConfigureView,
    ConfigureViewDeps,
} from "./popup-configure-view";
import {PopupRenderer} from "./popup-render";
import {PopupFormat} from "./popup-format";
import {SavedResponse} from "./popup-saved-response";
import {TabScope} from "./popup-tab-scope";
import {DataFilter} from "./popup-data-filter";
import {StorageData, TabInfo} from "../lib/types";

class PopupManager {
    private popupContext: PopupContext = PopupDOM.createPopupContext()

    async init(): Promise<void> {
        const extVersion = PopupDOM.getHtmlElement('extVersion')
        I18nUtils.applyI18n()
        this.renderIcons()
        if (extVersion)
            extVersion.textContent = `v${browser.runtime.getManifest().version}`
        await this.loadData()
        this.popupContext.currentTabId = await TabScope.queryCurrentTabId()
        this.setupEventListeners()
        PassphraseModal.setupPassphraseModal(this.popupContext)
        this.render()
    }

    private renderIcons(): void {
        const iconById: Partial<Record<PopupElementId, IconName>> = {
            copyLatestSummary: 'copy', copyLatestDescription: 'copy', copyPrompt: 'copy',
            copyResponseSummary: 'copy', copyResponseDescription: 'copy',
            configure: 'settings', clearData: 'trash'
        }
        Object.entries(iconById).forEach(([id, icon]) => {
            PopupDOM.getHtmlElement(id as PopupElementId)?.replaceChildren(IconUtils.create(icon))
        })
    }

    private async loadData(): Promise<void> {
        try {
            await browser.runtime.sendMessage({type: 'CLEANUP_OLD_DATA'})
        } catch (error) {
            console.warn('QA Trace: cleanup failed', error)
        }

        const storageData = await StorageManager.getStorage()
        storageData.networkRequests = await StorageManager.getNetworkRequests()
        this.popupContext.storageData = storageData
        this.popupContext.configuration = await ExtensionConfigurationManager.getConfiguration()
        PromptConfirmation.updateSendToLLMOrTriggerWebhookVisibility(this.popupContext)
    }

    private setupEventListeners(): void {
        PopupDOM.getHtmlElement('clearData')?.addEventListener('click', async () => {
            await this.clearData()
        })

        PopupDOM.getHtmlElement('showAllTabs')?.addEventListener('change', (event) => {
            this.popupContext.showAllTabs = (event.target as HTMLInputElement).checked
            this.render()
        })

        PopupDOM.getHtmlElement('configure')?.addEventListener('click', async () => {
            await this.openConfigurationPage()
        })

        PopupDOM.getHtmlElement('getPrompt')?.addEventListener('click', async () => {
            this.popupContext.actionFilter = ''
            await this.showConfigureView()
        })

        const statsGrid = PopupDOM.getHtmlElement('statsGrid')
        const cardOf = (event: Event) => (event.target as HTMLElement).closest<HTMLElement>('.stat-card')
        statsGrid?.addEventListener('click', (event) => {
            const section = cardOf(event)?.dataset.section
            if (section)
                document.getElementById(section)?.scrollIntoView({block: 'start'})
        })
        statsGrid?.addEventListener('keydown', (event) => {
            const card = cardOf(event)
            if (card && (event.key === 'Enter' || event.key === ' ')) {
                event.preventDefault()
                card.click()
            }
        })

        this.delegateClicks('errorsList', [
            {selector: '.btn-browse-error', data: 'errorId', handle: (id) => void this.openDetailView('error', id)},
            {selector: '.btn-copy-error', data: 'errorIndex', handle: this.onIndex((i) => this.copyRecentErrorDetails(i))},
            {selector: '.btn-copy-screenshot', data: 'errorIndex', handle: this.onIndex((i) => this.copyRecentErrorScreenshot(i))}
        ])

        this.delegateClicks('networkRequestsList', [
            {selector: '.btn-browse-network-request', data: 'requestId', handle: (id) => void this.openDetailView('network', id)},
            {selector: '.btn-copy-network-request', data: 'requestIndex', handle: this.onIndex((i) => this.copyNetworkRequestDetails(i))}
        ])

        PopupDOM.getHtmlElement('downloadNetworkRequests')?.addEventListener('click', () => {
            this.downloadNetworkRequests()
        })

        PopupDOM.getHtmlElement('copyLatestSummary')?.addEventListener('click', async () => {
            const summary = PopupDOM.getHtmlElement('latestResponseSummary') as HTMLInputElement
            if (summary)
                await this.copyToClipboard(summary.value)
        })

        PopupDOM.getHtmlElement('copyLatestDescription')?.addEventListener('click', async () => {
            const description = PopupDOM.getHtmlElement('latestResponseDescription') as HTMLTextAreaElement
            if (description)
                await this.copyToClipboard(description.value)
        })
    }

    private delegateClicks(listId: PopupElementId, handlers: Array<{selector: string, data: string, handle: (value: string) => void}>): void {
        PopupDOM.getHtmlElement(listId)?.addEventListener('click', (event) => {
            const target = event.target as HTMLElement
            for (const {selector, data, handle} of handlers) {
                const btn = target.closest(selector) as HTMLElement | null
                if (btn) {
                    const value = btn.dataset[data]
                    if (value != null)
                        handle(value)
                    return
                }
            }
        })
    }

    private onIndex(fn: (index: number) => unknown): (value: string) => void {
        return (value) => {
            const index = Number(value)
            if (!Number.isNaN(index))
                void fn(index)
        }
    }

    private scoped<K extends 'userActions' | 'errors' | 'networkRequests'>(key: K): StorageData[K] {
        const {storageData, currentTabId, showAllTabs} = this.popupContext
        const items: Array<{ tabInfo?: TabInfo }> = storageData?.[key] ?? []
        return DataFilter.scopeToTab(items, currentTabId, showAllTabs) as StorageData[K]
    }

    private renderScopedCount(element: PopupElementId, scoped: unknown[], total: unknown[]): void {
        PopupDOM.getHtmlElement(element)?.replaceChildren(
            PopupFormat.formatScopedCount(scoped.length, total.length, this.popupContext.showAllTabs)
        )
    }

    private emptyMessage(defaultKey: string, onTabKey: string, total: unknown[]): string {
        return !this.popupContext.showAllTabs && total.length > 0
            ? browser.i18n.getMessage(onTabKey, total.length.toString())
            : browser.i18n.getMessage(defaultKey)
    }

    private render(): void {
        if (!this.popupContext.storageData)
            return

        const {userActions, errors} = this.popupContext.storageData
        const scopedActions = this.scoped('userActions')
        const scopedErrors = this.scoped('errors')
        this.renderScopedCount('userActionsCount', scopedActions, userActions)
        this.renderScopedCount('errorsCount', scopedErrors, errors)

        const usage = StorageManager.storageUsage(this.popupContext.storageData)
        if (usage) {
            const storageCard = PopupDOM.getHtmlElement('storageStatCard')
            storageCard?.classList.toggle('storage-notice', usage.percent >= STORAGE_NOTICE_PERCENT && usage.percent < STORAGE_WARNING_PERCENT)
            storageCard?.classList.toggle('storage-high', usage.percent >= STORAGE_WARNING_PERCENT)
            PopupDOM.getHtmlElement('storageUsedPercent')?.replaceChildren(`${usage.percent}%`)
            PopupDOM.getHtmlElement('storageUsedBytes')?.replaceChildren(formatBytes(usage.bytes))
            PopupDOM.getHtmlElement('storageBreakdown')?.replaceChildren(PopupRenderer.buildStorageBreakdown([
                {label: browser.i18n.getMessage('popup_user_actions'), size: formatBytes(usage.userActions)},
                {label: browser.i18n.getMessage('popup_errors'), size: formatBytes(usage.errors), hint: browser.i18n.getMessage('popup_storage_errors_hint')},
                {label: browser.i18n.getMessage('popup_network_requests'), size: formatBytes(usage.requests)}
            ]))
        }

        const actionsList = PopupDOM.getHtmlElement('actionsList')
        if (actionsList) {
            actionsList.replaceChildren(PopupRenderer.buildRecentActions(
                scopedActions.slice(0, 5),
                this.emptyMessage('popup_no_actions_detected', 'popup_no_actions_on_tab', userActions)
            ))
        }

        const errorsList = PopupDOM.getHtmlElement('errorsList')
        if (errorsList) {
            errorsList.replaceChildren(PopupRenderer.buildRecentErrors(
                scopedErrors.slice(0, 5),
                this.emptyMessage('popup_no_errors_detected', 'popup_no_errors_on_tab', errors),
                browser.i18n.getMessage('popup_error_copy'),
                browser.i18n.getMessage('popup_error_copy_screenshot'),
                browser.i18n.getMessage('popup_browse')
            ))
        }

        this.renderNetworkRequests()

        void SavedResponse.renderLatestResponse(this.popupContext)
    }

    private renderNetworkRequests(): void {
        if (!this.popupContext.storageData)
            return

        const networkTrackingEnabled = !!this.popupContext.configuration?.allNetworkRequestsUrls?.length
        const networkRequests = this.popupContext.storageData.networkRequests
        const scopedRequests = this.scoped('networkRequests')
        // Keep already-captured requests reachable even after tracking is turned off for the origin.
        const showNetwork = networkTrackingEnabled || networkRequests.length > 0

        PopupDOM.toggleVisible('networkRequestsStatCard', showNetwork)
        PopupDOM.getHtmlElement('statsGrid')?.classList.toggle('stats-with-network', showNetwork)
        PopupDOM.toggleVisible('recentNetworkRequestsSection', showNetwork)
        PopupDOM.toggleVisible('downloadNetworkRequests', scopedRequests.length > 0)
        this.renderScopedCount('networkRequestsCount', scopedRequests, networkRequests)

        const networkRequestsList = PopupDOM.getHtmlElement('networkRequestsList')
        if (networkRequestsList) {
            networkRequestsList.replaceChildren(PopupRenderer.buildRecentNetworkRequests(
                scopedRequests.slice(0, 5),
                this.emptyMessage('popup_no_network_requests', 'popup_no_requests_on_tab', networkRequests),
                browser.i18n.getMessage('popup_error_copy'),
                browser.i18n.getMessage('popup_browse')
            ))
        }
    }

    private async clearData(): Promise<void> {
        await browser.runtime.sendMessage({type: 'CLEAR_DATA'})
        await SavedResponse.clearSavedLLMResponse()
        await this.loadData()
        this.render()
    }

    private async openConfigurationPage(): Promise<void> {
        await browser.tabs.create({
            url: browser.runtime.getURL('src/configuration/configuration.html')
        })
    }

    private async openDetailView(type: 'network' | 'error', id: string): Promise<void> {
        await browser.tabs.create({
            url: browser.runtime.getURL(`src/detail-view/detail-view.html?type=${type}&id=${encodeURIComponent(id)}`)
        })
    }

    private async showConfigureView(): Promise<void> {
        const deps: ConfigureViewDeps = {
            loadData: () => this.loadData(),
            showConfigureView: () => this.showConfigureView(),
            copyToClipboard: (text) => this.copyToClipboard(text),
        }
        try {
            if (!this.popupContext.configurePopupInitialized) {
                await ConfigureView.initializeConfigureView(this.popupContext, deps)
            } else {
                await ConfigureView.refreshConfigureViewState(this.popupContext, () => this.loadData())
            }
        } finally {
            PopupNavigation.showConfigureViewDOM()
        }
    }

    private async copyToClipboard(text: string): Promise<void> {
        if (!(await ClipboardUtils.writeText(text)))
            PopupDOM.showConfigureError(browser.i18n.getMessage('popup_failed_to_copy'))
    }

    private async copyRecentErrorDetails(errorIndex: number): Promise<void> {
        if (!this.popupContext.storageData)
            return
        const error = this.scoped('errors')[errorIndex]
        if (!error)
            return

        const payload = ErrorPromptUtils.mergeErrorForLocalCopy(
            error,
            this.popupContext.storageData.networkErrorPayloads || []
        )
        await this.copyToClipboard(PopupFormat.prettyJson(payload))
    }

    private async copyRecentErrorScreenshot(errorIndex: number): Promise<void> {
        if (!this.popupContext.storageData)
            return
        const error = this.scoped('errors')[errorIndex]
        if (!error || error.type !== 'ui' || !error.screenshotId)
            return
        const shot = this.popupContext.storageData.uiErrorScreenshots.find((s) => s.id === error.screenshotId)
        if (!shot?.imageDataUrl) {
            alert(browser.i18n.getMessage('popup_failed_to_copy'))
            return
        }
        try {
            await ScreenshotUtils.copyScreenshotToClipboard(shot.imageDataUrl)
        } catch {
            alert(browser.i18n.getMessage('popup_failed_to_copy'))
        }
    }

    private async copyNetworkRequestDetails(requestIndex: number): Promise<void> {
        if (!this.popupContext.storageData)
            return
        const request = this.scoped('networkRequests')[requestIndex]
        if (!request)
            return
        await this.copyToClipboard(PopupFormat.prettyJson(request))
    }

    private downloadNetworkRequests(): void {
        if (!this.popupContext.storageData)
            return
        const requests = this.scoped('networkRequests').slice().reverse()
        const json = PopupFormat.prettyJson(requests)
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
        const filename = `qa-trace-network-requests-${timestamp}.txt`

        const blob = new Blob([json], {type: 'text/plain'})
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = filename
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        setTimeout(() => URL.revokeObjectURL(url), 10000)
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    const popupManager = new PopupManager()
    await popupManager.init()
})
