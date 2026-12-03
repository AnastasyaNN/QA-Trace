import {ExtensionConfiguration, StorageData} from "../lib/types";
import {DEFAULT_CONFIGURATION} from "../lib/integrations";
import {ConfigurePopupConfig} from "./popup-configure-types";
import {TrackedTab} from "./popup-tab-scope";

export interface PopupContext {
    storageData: StorageData | null,
    configuration: ExtensionConfiguration,
    currentTabId: number | null,
    showAllTabs: boolean,

    configurePopupInitialized: boolean,
    configureCurrentTabId: number,
    configureConfig: ConfigurePopupConfig,
    actionFilter: string,
    previousTabScope: { selectedTabIds: Array<number | string> } | null,
    trackedTabs: TrackedTab[],
    expectedErrors: Set<string>,
    allErrorsExpected: boolean,
    userDefinedError: string,

    generatedPrompt: string,
    generatedSystemPrompt: string,
    systemPromptForTextarea: string,

    passphraseModalResolve: ((value: string | null) => void) | null,
}

export type PopupElementId = 'clearData' | 'configure' | 'getPrompt' | 'errorsList'
    | 'userActionsCount' | 'errorsCount' | 'showAllTabs'
    | 'sendToLLM' | 'triggerWebhook' | 'responseSection' | 'responseError' | 'responseSuccess'
    | 'configurationError' | 'responseFields'
    | 'passphraseModal' | 'passphraseModalInput' | 'passphraseModalPurpose' | 'passphraseModalOk' | 'passphraseModalCancel'
    | 'mainView' | 'configureView' | 'promptConfirmationView'
    | 'userErrorDescription' | 'actionsList' | 'actionPickerList' | 'actionFilter' | 'selectAllActions' | 'timeWindowMinutes'
    | 'actionMatchPrev' | 'actionMatchNext' | 'actionMatchCount'
    | 'availableActionsBadge' | 'tabsCountBadge' | 'includeAllTabs' | 'tabScopeList' | 'allErrorsExpected'
    | 'filteredErrorsContainer' | 'backToMain' | 'generateBtn' | 'backToConfigure' | 'copyPrompt'
    | 'copyResponseSummary' | 'copyResponseDescription' | 'responseSummary' | 'responseDescription'
    | 'stepsConfigSection' | 'fullConfigSection' | 'modeConfigSection' | 'reviewSection'
    | 'expectedErrorsSection' | 'unexpectedBehaviorSection' | 'tabScopeEmpty' | 'dataScopeSection'
    | 'configPreview' | 'promptTextarea'
    | 'latestResponseSection' | 'latestResponseSummary' | 'latestResponseDescription'
    | 'copyLatestSummary' | 'copyLatestDescription'
    | 'recentNetworkRequestsSection' | 'networkRequestsList' | 'downloadNetworkRequests'
    | 'networkRequestsStatCard' | 'networkRequestsCount' | 'statsGrid'
    | 'storageStatCard' | 'storageUsedPercent' | 'storageUsedBytes' | 'storageBreakdown'
    | 'extVersion'

export class PopupDOM {
    static createPopupContext(): PopupContext {
        return {
            storageData: null,
            configuration: DEFAULT_CONFIGURATION,
            currentTabId: null,
            showAllTabs: false,
            configurePopupInitialized: false,
            configureCurrentTabId: 0,
            configureConfig: {
                mode: 'steps',
                actionsCount: 50,
                timeWindowMinutes: 90,
                includeAllTabs: false,
                selectedTabIds: []
            },
            actionFilter: '',
            previousTabScope: null,
            trackedTabs: [],
            expectedErrors: new Set(),
            allErrorsExpected: false,
            userDefinedError: '',
            generatedPrompt: '',
            generatedSystemPrompt: '',
            systemPromptForTextarea: '',
            passphraseModalResolve: null,
        }
    }

    static getHtmlElement(element: PopupElementId): HTMLElement | null {
        return document.getElementById(element)
    }

    static toggleVisible(element: PopupElementId, visible: boolean): void {
        const el = PopupDOM.getHtmlElement(element)
        if (el)
            el.style.display = visible ? '' : 'none'
    }

    static showConfigureError(message: string): void {
        const configurationError = PopupDOM.getHtmlElement('configurationError')
        if (configurationError) {
            configurationError.style.display = 'block'
            configurationError.textContent = message
        }
    }
}
