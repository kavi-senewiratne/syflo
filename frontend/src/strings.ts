/**
 * strings.ts
 *
 * Typisierte String-Map für die App language (CONTEXT.md, Grill 2026-07-24):
 * Deutsch + Englisch, bewusst OHNE i18n-Framework — bei zwei Locales wären
 * Pluralregeln und Lazy-Loading nur Ballast. `en` ist die Quelle der Typen;
 * `de: Strings` zwingt per Compiler dazu, dass jede neue UI-Zeile in beiden
 * Sprachen existiert. Strings mit Einsetzwerten sind Funktionen.
 *
 * Nicht hierüber laufen: die Sprach-Labels selbst ("English"/"Deutsch",
 * appLanguage.ts — immer in der eigenen Sprache), Modell-Namen, Thinking
 * quotes (Inhalt, kein Chrome) und Backend-Fehlertexte (V1-Scope-Cut).
 */

import { getAppLanguage, useAppLanguage, type AppLanguage } from './appLanguage';
import type { ChatGroupLabel } from './components/Sidebar/groupChatsByDate';

const en = {
  settings: {
    title: 'Settings',
    close: 'Close',
    loading: 'Loading settings…',
    tabs: {
      appearance: 'Appearance',
      model: 'Model',
      search: 'Web search',
      language: 'Language',
      instructions: 'Instructions',
    },
    activeModelDot: 'Active model configuration',
    appearance: {
      theme: 'Theme',
      note: 'Themes apply instantly — no activation needed.',
    },
    language: {
      appLanguage: 'App language',
      dictation: 'Dictation',
      dictationBadge: 'Automatic · German + English',
      // Question correction (ADR-0019, mockup-german-correction §03 A2): one
      // switch, the language is the App language — this copy names it.
      correction: 'Correct my questions',
      correctionAria: 'Correct my questions before sending',
    },
    instructions: {
      label: 'Custom instructions',
      switchAria: 'Apply custom instructions',
      switchOnTitle: 'Applied to every chat reply',
      switchOffTitle: 'Turned off — the text stays saved',
      placeholder: 'e.g. After every answer, correct the German in my message and list new vocabulary with articles.',
      note: 'Sent with every chat reply in all chat trees; your instructions take precedence over the built-in style rules. Explain, chat titles and summaries are not affected. The switch turns them off without deleting the text.',
    },
    model: {
      stepProvider: 'Provider',
      stepModel: 'Model',
      stepModels: 'Models',
      stepApiKey: 'API Key',
      // Card labels of the five providers (ADR-0008).
      providerLabels: {
        ollama: 'Ollama (local)',
        gemini: 'Gemini',
        groq: 'Groq',
        openai: 'OpenAI',
        anthropic: 'Claude',
      },
      // Data fate per provider (grill decision Q13, honesty required): one
      // line under the provider grid — including the uncomfortable Gemini
      // free-tier truth.
      dataNotes: {
        ollama: 'Chat data never leaves this device.',
        gemini: 'Requests go to Google under your own key. On the free quota, Google may use them to improve its products.',
        groq: 'Requests go to Groq under your own key.',
        openai: 'Requests go to OpenAI under your own key.',
        anthropic: 'Requests go to Anthropic under your own key.',
      },
      costFree: 'Free',
      costPaid: 'Pay per use',
      // Provider-card origin hint (Variante B: cost moved to step 2).
      originCloud: 'Cloud',
      originLocal: 'Local',
      activeBadge: 'Active',
      activeTitle: 'Currently in use',
      keySaved: 'saved',
      keyPlaceholderSet: '••••••••••',
      keyPlaceholderEmpty: 'sk-…',
      keyShow: 'Show API key',
      keyHide: 'Hide API key',
      keyRemove: 'Remove',
      keyNote: 'Your key stays in Syflo’s local database on this device. It is sent to no one except the provider itself — never to third parties, never into logs or the repository, and never back to this screen. To check a saved key, remove it and paste it again.',
      // Step-by-step guides per cloud provider (ADR-0008) — the link URL
      // comes from the registry (keyUrl), not from the strings.
      keyGuides: {
        gemini: {
          title: "Don't have an API key yet?",
          body: 'Create a key at Google AI Studio in about a minute — free quota included, no credit card needed.',
        },
        groq: {
          title: "Don't have an API key yet?",
          body: 'Create a key in the GroqCloud console in about a minute — free quota included, no credit card needed.',
        },
        openai: {
          title: "Don't have an API key yet?",
          body: "You'll need a free OpenAI account and a $5 starter balance. Creating the key takes about a minute.",
        },
        anthropic: {
          title: "Don't have an API key yet?",
          body: 'You need an Anthropic account with a small credit balance at console.anthropic.com. Creating the key takes about a minute.',
        },
      },
      // Badge for text-only models (e.g. Groq gpt-oss) in the dropdown.
      textOnlyBadge: 'no images',
      // Cost-tier model list (mockup-model-cost-tiers Variante B, 2026-07-30).
      tierFree: 'Free tier',
      tierPaid: 'Requires billing',
      tierFreeNote: (time: string) => `resets ${time}`,
      tierPaidNote: 'pay per use',
      // W10: the one-sentence mental model — the tier belongs to the KEY,
      // not to the model. Shown on demand (info icon), never as list text.
      tierTooltip:
        'Free means a small daily quota from your provider, without a credit card. ' +
        'If you set up billing later, the same model keeps working — billed per use. ' +
        'Your API key stays the same.',
      billingNeeded: 'Billing required',
      perDay: (n: number) => `${n} / day`,
      priceMTok: (usd: number) => `$${usd} / MTok`,
      // Usage block at the bottom of the model tab (costs always an estimate).
      usageTitle: 'Usage this month',
      usageEstimate: (usd: string) => `~$${usd} estimated`,
      usageRequestsToday: (n: number, max?: number) =>
        max ? `${n} / ${max} requests today` : `${n} requests today`,
      usagePricesAsOf: (date: string) => `Prices as of ${date}`,
      guideCta: 'Get your API key',
      guideWhat: 'What $5 gets you',
      guideMiniMessages: '~10,000 messages',
      guide4oMessages: '~500 messages',
      guidePricing: 'Full pricing',
      refreshList: 'Refresh model list',
      rowInstalled: 'Installed',
      rowCanThink: ' · can think',
      ollamaUnreachable: "Ollama isn't reachable at localhost:11434. Syflo starts it by itself once it is installed — install Ollama, or start it yourself if it lives somewhere Syflo can't find.",
      // No data-fate sentence here — that lives in dataNotes.ollama.
      // The link under the Linux one-liner: it opens the download page, so
      // the label says that — "Install" next to a copyable command read as
      // two ways to do the same thing (user feedback 2026-10-31).
      installOllama: 'Open ollama.com',
      // The local library (grill 2026-10-27; design/mockup-local-library.html
      // §01 A, §02 A, §03 A, §04 A, §05 A, §06 B, §07 C — chosen 2026-10-27
      // and 2026-10-31): the machine's facts, the model that fits them with
      // a download IN the app, and ONE list in which every model appears
      // once — installed ones as radio rows (saved by Activate at the
      // bottom, like the cloud list), fitting ones as download rows.
      library: {
        // §08 C (chosen 2026-11-02): icon, label, then one chip for the
        // machine and one for its memory — a long GPU name moves the memory
        // chip to the next line instead of breaking "16 GB / graphics memory".
        hardwareLabel: 'Your machine',
        hardwareUnified: 'Apple Silicon',
        hardwareNoGpu: 'no GPU detected',
        hardwareVram: (gb: number) => `${gb} GB graphics memory`,
        hardwareUnifiedGb: (gb: number) => `${gb} GB usable for models`,
        hardwareRam: (gb: number) => `${gb} GB RAM`,
        recommendedTitle: 'Recommended for this machine',
        downloadSize: (gb: number) => `${gb} GB download`,
        fitsWindow: 'fits with a 32k window',
        needsGb: (gb: number) => `needs ${gb} GB`,
        fitsNote: 'Runs entirely on the graphics card — nothing leaves this device.',
        cpuNote: 'The smallest model. It runs on the processor and answers noticeably slower than the cloud.',
        download: 'Download',
        downloadAnyway: 'Download anyway',
        progress: (done: string, total: string) => `${done} of ${total}`,
        readyWindow: (k: number) => `ready · ${k}k window`,
        readyNoWindow: 'ready · window not set',
        readyNote: 'Downloaded and set up. Answers keep coming from the cloud until you switch.',
        switchNow: 'Answer locally now',
        installed: 'installed',
        alsoFits: 'fits too',
        recommendedBadge: 'Recommended',
        needsOllama: 'You need Ollama for this.',
        linuxOneLiner: 'On Linux, one line in the terminal is enough:',
        copy: 'Copy command',
        copied: 'Copied',
        afterInstall: 'Once Ollama is running, this becomes the download button.',
        remove: (name: string) => `Remove ${name}`,
        downloadFailed: (why: string) => `Download failed: ${why}`,
        removeFailed: (why: string) => `Could not remove the model: ${why}`,
        // The window of an installed model, and the door for models pulled
        // outside Syflo that still sit at Ollama's small default.
        windowBadge: (k: number) => `${k}k window`,
        windowUnknown: 'window not measured yet',
        setWindow: 'Set 32k window',
        setWindowNote: 'A paper needs a 32k window. Below that, Ollama cuts the document off silently.',
        setWindowFailed: (why: string) => `Could not set the window: ${why}`,
      },
    },
    // W3 (design/mockup-onboarding-flow.html §06): the search as a provider
    // row. W1 asks at the point of need, but a reader who has not opened a PDF
    // never reaches that point — so the same key has a home here. Numbers and
    // limits, never a recommendation (§07's language rule).
    search: {
      // Its own tab (user decision 2026-08-24), between Model and Language:
      // both answer "where do Syflo's answers come from?".
      label: 'Web search',
      removeKey: 'Remove key',
      keyLabel: 'Tavily API key',
      // No trailing ellipsis: the provider-key input on this same tab is found
      // in tests by a placeholder regex that an "…" would also match, and two
      // hits fail the query. A shape is more useful than a truncation anyway.
      keyPlaceholder: 'tvly-xxxxxxxx',
      /* Shown in the stored-state chip when the key is too short for a safe
         fingerprint — still says "a key is here", proves nothing more. */
      keyMasked: 'tvly-••••••••',
      getKey: 'Get a free key',
      /* The sell, folded into the Model tab's guide-block pattern
         (mockup-search-settings-key-states.html, variant C): rendered only
         while no key is stored. */
      guideTitle: 'Get a free Tavily key',
      guideBody:
        '1000 searches a month, no credit card. Without a key Syflo answers from what the model knows, and cannot search for the PDF of a reference the paper does not link.',
      /* A plan fact, not a pitch — stays visible with a key stored
         (user decision 2026-09-12). */
      storedAllowance: 'Your free allowance: 1000 searches a month, ~33 a day.',
    },
    footer: {
      activated: 'Activated',
      needsKey: (label: string) => `Add an API key to activate ${label}`,
      clickActivate: 'Click Activate to apply your selection',
      selectionActive: 'Current selection is active',
      saved: 'Saved',
      clickSave: 'Click Save to apply your changes',
      instructionsOn: 'Applied to every chat reply',
      instructionsOff: 'Instructions are off',
      save: 'Save',
      saving: 'Saving…',
      activate: 'Activate',
      activating: 'Activating…',
      saveTitleDirty: 'Save and apply these instructions',
      saveTitleClean: 'No changes to save',
      activateTitleNeedsKey: (label: string) => `Enter a ${label} API key first`,
      activateTitleClean: 'No changes to activate',
      activateTitleDirty: 'Apply and activate this configuration',
    },
    sectionsAria: 'Settings sections',
    errors: {
      saveFailed: 'Failed to save settings',
      saveInstructionsFailed: 'Failed to save instructions',
      removeKeyFailed: 'Failed to remove API key',
    },
  },
  chatArea: {
    emptyTitle: 'How can I help you today?',
    emptySubtitle: 'Select a chat from the sidebar or start a new one.',
    toggleHighlightsTitle: 'Show all highlights of this tree',
    highlightsButton: 'Highlights',
    branchedFrom: 'Branched from ',
    emptyChatTitle: 'Start the conversation',
    emptyChatHint: 'Right-click any word in a response to get a definition or branch a new chat.',
    // One-time suggestion pills over the composer (mockup-suggestions.html).
    suggestOverview: 'Give me an overview of the content.',
    suggestMeaning: 'What does this mean here?',
    scrollToLatest: 'Scroll to latest',
    dropFiles: 'Drop files to attach',
    attachmentsHeading: 'Attachments',
    feedbackCommandDesc: 'Send a bug report or idea to the Syflo team',
    // /btw in the slash menu — the one place the command is discovered, so
    // the description carries the promise instead of a line in the composer.
    btwCommandDesc: 'Ask a side question — not saved to this chat',
    // /note (design/mockup-notes.html §01b): a note on this chat, never sent
    // to the model.
    noteCommandDesc: 'Keep a note on this chat',
    noteLineLabel: 'Note',
    noteLineEdit: 'Edit note',
    // /branch (design/mockup-branch-command.html). The command name is not
    // translated — same rule as /btw — but everything around it is.
    branchCommandDesc: 'Open a branch on a topic you type',
    branchUnder: (title: string) => `under ${title}`,
    branchTargetHeading: 'Create the branch under',
    branchTargetChange: 'Change where the branch is created',
    quoteFrom: (label: string) => `from "${label}"`,
    removeQuote: 'Remove quote',
    // /btw (design/mockup-btw-composer-fold.html). The command itself stays
    // "/btw" in both languages — it is the panel's name too, so nothing here
    // translates it.
    btwKeep: 'Keep in chat',
    btwBranch: 'Make a branch',
    // Nobody answered inside the aside's 30-second budget. Said plainly,
    // because the SDK's own "Request was aborted." explains nothing and names
    // no way out (user report with picture 2026-08-20). An aside is cheap to
    // repeat, so the sentence says so.
    btwTimeout: 'No model answered in time. Ask again.',
    // Branch trace (design/mockup-branch-trace.html): the line a passage-less
    // branch leaves at the point in the transcript where it was opened. The
    // pill carries the raw command name — "/btw" and "/branch" are the same
    // in both languages, like the panel — so only the wording around it lives
    // here.
    traceOpenBranch: 'Open branch',
    traceMore: (n: number) => (n === 1 ? 'Show 1 more branch' : `Show ${n} more branches`),
    traceLess: 'Show fewer',
    // Back-link in the header of a branch that has no quote (`/branch`):
    // jumps to its line in the parent transcript.
    traceBackTo: 'Branched off in ',
    attach: 'Attach',
    menuMedia: 'Media',
    // One upload entry for both file kinds (ADR-0013 decision 8): the pill
    // names what it takes, the kind is detected from the file.
    menuFile: 'Upload file',
    menuFileKinds: 'PDF, HTML',
    menuResearchPaper: 'Research paper',
    menuYouTubeTranscript: 'YouTube Transcript',
    menuWebpage: 'Web page',
    uploadingPdf: 'Uploading file…',
    warmingUpLocalModel: 'Warming up the local model…',
    placeholderAsk: 'Ask anything',
    placeholderAskQuote: 'Ask about this…',
    transcribing: 'Transcribing…',
    startRecording: 'Start recording',
    stopRecording: 'Stop recording',
    stopResponse: 'Stop response',
    send: 'Send',
    recordingVolumeAria: 'Recording volume',
    // Visible auto-retry after a 429 (ADR-0008).
    rateLimited: (seconds: number) => `Rate limit reached — retrying in ${seconds}s`,
    // Countdown hit 0 but the retry round-trip is still in flight.
    retrying: 'Retrying…',
    // Precise wait row above the bubble (mockup-quota-states §10, variant
    // C): names WHICH minute limit bit and on which model. The generic
    // rateLimited/retrying strings stay as fallback for old events.
    rateLimitScopeRequests: 'requests',
    rateLimitScopeTokens: 'tokens',
    rateLimitedScoped: (scope: string, model: string, seconds: number) =>
      `Per-minute limit (${scope}) on ${model} — resuming in ${seconds} s`,
    retryingOn: (model: string) => `Retrying on ${model}…`,
    // The provider's servers are saturated, not our quota (503 "high
    // demand", mockup-truncated-answer §03). Names the provider, the wait
    // and which attempt this is — so the wait reads as progress, not as a
    // hang. Its own copy because "rate limit" would blame the wrong thing.
    overloadedWaiting: (provider: string, seconds: number, attempt: number, max: number) =>
      `${provider} is overloaded — retrying in ${seconds}s (${attempt} of ${max})`,
    overloadedRetrying: (provider: string, attempt: number, max: number) =>
      `${provider} is overloaded — retrying (${attempt} of ${max})…`,
    // Every retry used up. Names the provider, not the quota — nothing the
    // user owns ran out here.
    failOverloaded: (provider: string) =>
      `${provider} is overloaded — three attempts came back empty.`,
    // The answer stopped mid-thought (mockup-truncated-answer §01). With a
    // time mark the line answers the reader's actual question — "why does it
    // stop here?" — without scrolling.
    truncated: 'The answer broke off mid-sentence.',
    truncatedAtMark: (mark: string) => `The answer broke off mid-sentence — last at ${mark}.`,
    // A continued answer whose seam could not be verified
    // (mockup-truncated-answer §04): part of the text may be missing.
    seamSuspect: 'This answer was stitched together from two parts — something may be missing at the seam.',
    seamRegenerate: 'Regenerate answer',
    continueWriting: 'Continue',
    // Another provider stepped in for this answer (limit on the active one).
    failover: (fromLabel: string, toLabel: string, modelLabel: string) =>
      `Quota reached on ${fromLabel} — this answer comes from ${toLabel} (${modelLabel}).`,
    // Sibling model of the SAME provider stepped in (the common case —
    // limits are per model).
    failoverSameProvider: (fromModelLabel: string, toModelLabel: string) =>
      `Quota reached on ${fromModelLabel} — this answer comes from ${toModelLabel}.`,
    // Reason-true failover notes (mockup-model-flow §11): the SSE event
    // carries WHY the ladder moved on — no_vision and model_unavailable get
    // their own copy instead of falsely claiming "Quota reached". Same
    // naming rules as the quota pair: same provider → model labels,
    // cross-provider → provider labels + model.
    failoverNoVision: (fromLabel: string, toLabel: string, modelLabel: string) =>
      `${fromLabel} can't read images — this answer comes from ${toLabel} (${modelLabel}).`,
    failoverNoVisionSameProvider: (fromModelLabel: string, toModelLabel: string) =>
      `${fromModelLabel} can't read images — this answer comes from ${toModelLabel}.`,
    failoverUnavailable: (fromLabel: string, toLabel: string, modelLabel: string) =>
      `${fromLabel} is no longer available — this answer comes from ${toLabel} (${modelLabel}).`,
    failoverUnavailableSameProvider: (fromModelLabel: string, toModelLabel: string) =>
      `${fromModelLabel} is no longer available — this answer comes from ${toModelLabel}.`,
    // The model went silent before its first word and the ladder moved on
    // rather than sit out the deadline (2026-09-01). Deliberately not
    // "Quota reached": nothing was refused, nothing was used up.
    failoverStalled: (fromLabel: string, toLabel: string, modelLabel: string) =>
      `${fromLabel} was not answering — this answer comes from ${toLabel} (${modelLabel}).`,
    failoverStalledSameProvider: (fromModelLabel: string, toModelLabel: string) =>
      `${fromModelLabel} was not answering — this answer comes from ${toModelLabel}.`,
    // The failover exhausted ALL candidate models — the error row explains
    // why and (with an installed local model) offers the emergency path.
    quotaExhausted: 'All cloud quotas are used up for now.',
    retryLocal: 'Answer with the local model',
    retryLocalNote: 'The local model can be much slower.',
    // Long cooldown (daily limit): no retry button at all — this clock line
    // answers "when does the cloud come back?" instead. "expected"/"around"
    // stay in the copy: UTC midnight is an estimate and the cooldown memory
    // does not survive a backend restart (mockup-quota-states §04).
    quotaRetryAtTime: (time: string) => `Expected to be available again around ${time}.`,
    // Short cooldown: the retry button stays visible but disabled, counting
    // down inside itself until a click can actually work (§05, variant B).
    retryCountdown: (seconds: number) => `Try again (${seconds} s)`,
    // Precise copy per quotaReason (mockup-quota-states v3, 2026-07-26) —
    // the generic quotaExhausted line stays as the fallback for errors
    // without a reason (e.g. after a backend restart).
    quotaDaily: 'The daily quota of the cloud models is used up.',
    quotaMinute: 'The cloud models are at their per-minute limits right now.',
    quotaMinuteNote: 'Several questions in quick succession — web searches count as extra requests, too.',
    quotaTooLarge: 'The question plus its context is too large for the cloud limits.',
    // W4 (cost tiers 2026-07-30): a zero-limit 429 is a billing gate, not a
    // quota that resets — the card never promises a comeback time.
    quotaBilling: (model: string) => `${model} has no quota without billing.`,
    quotaBillingNote: 'Other free models and the local model are in the model menu as well.',
    retryWithModel: (model: string) => `Answer with ${model}`,
    setUpBilling: 'Set up billing',
    setUpBillingTip: 'Paid plan at your provider — your API key in Syflo stays the same.',
    raiseLimit: 'Raise limit',
    raiseLimitTip: 'A paid plan with your provider lifts the limits considerably — your API key in Syflo stays the same.',
    switchModelAction: 'Switch model',
    switchModelTip: 'A model with a bigger token budget often handles the question — the badges in the menu show which one is free. Picking one retries this answer right away.',
    // Honest cards per failReason (mockup-model-flow §05/§11) — one message
    // line, a button row, at most one footnote; explanations live in tooltips.
    failNoKey: (providerLabel: string) => `No API key is stored for ${providerLabel}.`,
    failBadKey: (providerLabel: string) => `The ${providerLabel} API key was rejected.`,
    addApiKey: 'Add API key',
    checkApiKey: 'Check API key',
    addApiKeyTip: 'Opens Settings · Models. After saving, "Try again" answers the question.',
    failNoVision: (modelLabel: string) => `${modelLabel} cannot read images.`,
    localVisionTip: (localModel: string) => `${localModel} understands images.`,
    switchModelVisionTip: 'Models without image understanding are labeled "no images" in the menu. Picking one retries this answer right away.',
    removeImageFootnote: 'Or remove the image from the question and send it again.',
    // Vision gate BEFORE sending (mockup-onboarding-flow §04 V1+V2, chosen
    // 2026-08-15): the check moved from send time to attach time, so nothing
    // is lost when the active model cannot read the image.
    visionChipWarning: (model: string) => `${model} can't read images`,
    visionSwitchTitle: 'Reading this image needs a different model.',
    visionSwitchAction: (model: string) => `Switch to ${model}`,
    visionRemoveImage: 'Remove image',
    // V2 — nothing configured can read images at all.
    visionNoneTitle: 'No model yet that reads images',
    visionNoneBody: 'Your configured models only understand text. These can read images:',
    visionSetupBadge: 'Set up',
    visionLoadBadge: 'Download',
    visionAskAnyway: 'Remove image and ask anyway',
    visionCloudRow: (requestsPerDay: number) =>
      `free · ${requestsPerDay} questions a day · get a key`,
    visionLocalRow: (size: string) => `local · private · ${size} download`,
    // G2 (mockup-onboarding-flow §07, chosen 2026-08-15): the daily-limit card
    // offers the OTHER free provider — with its quota and its limits, never a
    // recommendation.
    freeProviderOffer: (label: string, quota: string) =>
      `With a ${label} key you could keep working right away — ${quota}, free of charge.`,
    freeProviderNoImagesNote: (label: string) => `${label} does not read images, though.`,
    freeProviderAddAction: (label: string) => `Add ${label}`,
    freeProviderWait: 'Wait until tomorrow',
    // First run, variant O2 (mockup-onboarding-flow §03, chosen 2026-08-15):
    // the composer stays usable — typing, attaching, dictating all work — and
    // only sending is locked. The setup card used to replace the whole row, so
    // the app was sealed before the user could see what it was for.
    firstRunBanner: 'No model yet',
    firstRunBannerAction: 'set up in 1 minute',
    firstRunPillLabel: 'Set up model',
    firstRunSendTip: 'Answering needs a model — pick a path first',
    failNetwork: 'No connection to the Syflo backend.',
    networkFootnote: 'Is Syflo still running? If in doubt, restart the app.',
    failLocalMissing: (modelName: string) => `The local model ${modelName} is not installed.`,
    checkInSettings: 'Check in Settings',
    retryCloud: (modelLabel: string) => `Answer with ${modelLabel}`,
    retryCloudTip: (providerLabel: string) =>
      `Leaves private mode for this one answer — the question and paper context go to ${providerLabel}.`,
    installPrefix: 'Install: ',
    installSuffix: ' in the terminal.',
    failLocalUnreachable: 'Ollama is not reachable.',
    // Unanswered trailing question (§10): quiet meta row after silent losses.
    unanswered: 'Left without an answer.',
    resend: 'Send again',
  },
  messageBubble: {
    // Tooltip of a clickable time mark in a video overview.
    openAtTime: 'Open the video at this point',
    thinking: 'Thinking…',
    thoughtFor: (duration: string) => `Thought for ${duration}`,
    thoughts: 'Thoughts',
    interrupted: 'Interrupted',
    failed: 'The answer could not be generated.',
    retry: 'Try again',
    // "Ask differently" (design/mockup-ask-again.html, 2026-11-20): the quiet
    // pill under the chat's last question, the editor's exits, and the one
    // honest line before the old pair is replaced.
    reask: 'Ask differently',
    reaskSubmit: 'Ask again',
    reaskCancel: 'Cancel',
    reaskAriaLabel: 'Reworded question',
    reaskHighlightsLost: (n: number) =>
      n === 1 ? '1 highlight will be lost' : `${n} highlights will be lost`,
    // Question correction (ADR-0019, mockup-german-correction §01 B2): the
    // overline of the card under a corrected question, and the ring line
    // while the correction runs (§02 A).
    correction: 'Correction',
    correcting: 'Correcting',
    queuedNext: 'Waiting — up next',
    queued: (ahead: number) =>
      ahead === 1 ? 'Waiting — 1 request ahead' : `Waiting — ${ahead} requests ahead`,
    // Tooltip of the ahead-link (§07): previews the question the queue is
    // answering RIGHT NOW; clicking jumps to that chat.
    nowAnswering: (question: string) => `Now answering: “${question}…”`,
    // Tooltip of a clickable "Ask in chat" quote
    // (mockup-quote-jump-to-source.html, variant A).
    quoteJumpTitle: 'Go to the source of this quote',
    sources: 'Sources',
    // W2 (design/mockup-onboarding-flow.html §06). The card exists because the
    // model cannot say this itself: it was never told a web search exists.
    // Short, and no apology — the answer above is real, it is just older than
    // the question.
    /* Variant C of design/mockup-search-wish-card.html. Two facts the old copy
       left to inference: a Tavily key is the ONLY way Syflo searches at all
       (ADR-0012 dropped SearXNG), and the free tier is not a trial —
       1000 a month is ~33 a day, which covers everyday work. The offer is its
       own line: it is a different kind of sentence from what happened. */
    searchWish: {
      title: 'Answered without a web search',
      body: (query: string) => `Syflo wanted to look up “${query}”.`,
      offer: 'A free Tavily key switches web search on.',
      allowance: 'Free · 1000 a month, ~33 a day',
      rejectedTitle: 'The search key was rejected',
      rejectedBody: 'Tavily did not accept the stored key, so nobody looked.',
      replaceKey: 'Replace the key',
      quotaTitle: 'Search allowance used up',
      quotaBody: 'The 1000 searches for this month are gone — Tavily resets on the 1st.',
      addKey: 'Add a search key',
      keyTitle: 'Paste your Tavily key',
      /* Rides on the title line in parentheses: where the key lives is an
         aside, not a claim that deserves a line of its own. */
      keyBody: 'stored on this machine only',
      /* Second line: what the key does. Same split as `offer` above. */
      keyEffect: 'Syflo asks again right away, then searches whenever an answer needs it.',
      keyLabel: 'Tavily API key',
      keyPlaceholder: 'tvly-xxxxxxxx',
      save: 'Save & retry',
      saving: 'Saving…',
      getKey: 'Get a free key at tavily.com',
      dismiss: 'Dismiss',
      /* Save-&-retry receipt (mockup-search-key-saved.html, settled aside
         with an info mark). Two steps while the retry streams, one check
         when it lands; the future-tense clause is an aside, not a step. */
      savedTitle: 'Search key saved',
      savedAsking: 'Asking again below…',
      savedDone: 'asked again below.',
      savedAside: 'Web search stays on for every future answer.',
    },
    assistantThinking: 'Assistant is thinking',
    tipLabel: 'Tip: ',
  },
  attachmentChip: {
    renameAlias: 'Rename alias',
    remove: 'Remove',
    clickToRename: (alias: string) => `${alias} — click to rename`,
  },
  questionNav: {
    buttonLabel: (n: number) => `${n} questions`,
    buttonTitle: 'All questions in this chat',
    popoverHeading: 'Questions in this chat',
    previous: 'Previous question (Alt+↑)',
    next: 'Next question (Alt+↓)',
  },
  sidebar: {
    expand: 'Expand sidebar',
    collapse: 'Collapse sidebar',
    newChat: 'New Chat',
    settings: 'Settings',
    openSettings: 'Open settings',
    feedback: 'Feedback',
    openFeedback: 'Send feedback',
    switchToMindMap: 'Switch to Mind Map',
    switchToChat: 'Switch to Chat',
    // Notes view (design/mockup-notes.html §03): the head button switches the
    // middle column to the all-notes page, the sidebar lists the trees.
    switchToNotes: 'Show all notes',
    switchNotesToChat: 'Back to chat',
    notesHeading: 'Notes',
    noNotes: 'No notes yet — pick a highlight color and write one, or type /note in a chat.',
    rename: 'Rename',
    delete: 'Delete',
    deleteChatTitle: 'Delete chat?',
    // Split from one run-on sentence (design/mockup-delete-confirm-restructure.html,
    // variant A, decided 2026-08-29): the title sits in its own clamped quote
    // card, the consequence is a short separate line.
    deleteChatSubject: (title: string) => `"${title}"`,
    deleteChatConsequence: 'Will be permanently removed, along with all its branched chats.',
    deleteFailed: 'Could not delete the chat. Is the backend running?',
    cancel: 'Cancel',
    deleting: 'Deleting…',
    retry: 'Retry',
    noChats: 'No chats yet',
    allChats: 'All chats',
    // Pinned section (design/mockup-pinned-chats.html, variant A) — the
    // heading reads like a date section, the pin icon carries the difference.
    pinned: 'Pinned',
    pin: 'Pin chat',
    unpin: 'Unpin chat',
    // The parent of the date sections (design/mockup-sidebar-timeline-group.html,
    // variant B, decided 2026-08-16). One heading, so the whole clock side of
    // the sidebar puts itself away in a click. German "Verlauf" is the word the
    // user chose; "History" is its English counterpart and what a new user
    // looks for.
    timeline: 'History',
    // Categories — the third grouping in the root list, and the only one the
    // user owns (design/mockup-sidebar-categories-v2.html, decided 2026-08-16).
    newCategory: 'New category',
    newSubcategory: 'New subcategory',
    renameCategory: 'Rename',
    deleteCategory: 'Delete category',
    // The promise the menu makes out loud: a container is not its contents.
    deleteCategoryNote: (count: number) => count === 1
      ? 'The chat stays and returns to its date section.'
      : `The ${count} chats stay and return to their date sections.`,
    // The confirmation repeats that promise, because the modal is where the
    // deletion actually happens and "delete" reads as "delete the chats too".
    deleteCategoryTitle: 'Delete category?',
    deleteCategorySubject: (name: string) => `"${name}"`,
    deleteCategoryConsequence: (count: number) => count === 0
      ? 'Will be permanently removed. It holds no chats.'
      : count === 1
        ? 'Will be permanently removed. The chat in it stays and returns to its date section.'
        : `Will be permanently removed. The ${count} chats in it stay and return to their date sections.`,
    categoryOptions: 'Category options',
    categoryNamePlaceholder: 'Category name',
    moveToCategory: 'Move to category',
    // Files into the category itself rather than one of its subcategories —
    // without it the user has to back out of a submenu they only opened to
    // read the names.
    categoryItself: (name: string) => `${name} itself`,
    removeFromCategory: 'Remove from category',
    responseInProgress: 'Response in progress',
    queuedInQueue: 'Question waiting in queue',
    // Anzeige-Texte der Datums-Gruppen — groupChatsByDate.ts liefert die
    // Labels als stabile Schlüssel, übersetzt wird erst beim Rendern.
    groups: {
      'Today': 'Today',
      'Yesterday': 'Yesterday',
      'This week': 'This week',
      'Last week': 'Last week',
      'This month': 'This month',
      'Older': 'Older',
    } satisfies Record<ChatGroupLabel, string>,
  },
  feedback: {
    title: 'Send feedback',
    kindBug: 'Bug',
    kindIdea: 'Idea',
    kindQuestion: 'Question',
    placeholder: 'What happened, or what would help?',
    attachmentHint: "Images and videos aren't supported yet — please describe the problem in detail.",
    emailLabel: 'Your email (optional — only if you want a reply)',
    emailPlaceholder: 'you@example.com',
    cancel: 'Cancel',
    send: 'Send',
    sending: 'Sending…',
    sent: 'Feedback sent — thank you!',
    error: 'Could not send feedback. Please try again.',
    errorIssueLink: 'Open a GitHub issue instead',
    close: 'Close',
  },
  videoPane: {
    chapters: 'Chapters',
    transcript: 'Transcript',
    watchOnYouTube: 'Watch on YouTube',
    noChaptersTitle: 'No chapters yet',
    noChaptersBody:
      'The chapters are the sections of the video overview. Ask for the overview and they appear here.',
    // Three honest states instead of one wrong sentence
    // (design/mockup-truncated-answer.html §02): the overview question goes
    // out automatically on import, so "ask for it" was advice for something
    // already done.
    chaptersWriting: 'Writing the overview …',
    chaptersCut: 'The overview broke off',
    chaptersCutAtMark: (mark: string) => `The overview broke off at ${mark}`,
    // Not cut — finished, and still short. A provider that ends cleanly after
    // a quarter of the video (Flash Lite, 2026-08-18) leaves nothing to
    // "break off", and saying so anyway would be a lie about what happened.
    chaptersShortAtMark: (mark: string) => `The overview stops at ${mark}`,
    chaptersCutBody: (duration: string) =>
      `Only part of the ${duration} video has been structured so far.`,
    continueOverview: 'Continue',
    embedBlockedTitle: "This video can't play inside Syflo",
    embedBlockedBody:
      'The channel has disabled embedding. The transcript is attached all the same — the overview and every question work exactly as usual; only the picture has to open on YouTube.',
    jumpTo: (mark: string) => `Jump to ${mark}`,
  },
  // The HTML source pane in the middle column (ADR-0013,
  // design/mockup-html-app.html variant B).
  htmlPane: {
    kind: 'HTML',
    subtitle: (sections: number, frozen: boolean) =>
      `HTML · ${sections} ${sections === 1 ? 'section' : 'sections'}${frozen ? ' · fully frozen' : ''}`,
    outline: 'Outline',
    outlineEmpty: 'This page has no headings',
    unfrozenBadge: (n: number) => `${n} open`,
    unfrozenTitle: 'Not frozen',
    retry: 'Try again',
    loading: 'Opening page …',
    loadFailed: 'The page could not be opened',
    frameTitle: (title: string) => `HTML source: ${title}`,
    // The exact reason per resource, as the backend names it. Anything the
    // backend adds later prints verbatim rather than as a guess.
    reason: (reason: string) => {
      switch (reason) {
        case 'no-internet': return 'no internet';
        case 'timeout': return 'timed out';
        case 'too-large': return 'too large';
        case 'blocked-local-address': return 'blocked local address';
        default: return /^http-(\d+)$/.test(reason) ? `HTTP ${reason.slice(5)}` : reason;
      }
    },
    resourceLine: (url: string, reason: string) => `${url}: ${reason}`,
    // Warning card under the first answer (variant B).
    cardTitle: (n: number) => `${n} ${n === 1 ? 'resource' : 'resources'} not frozen`,
    // Web page dialog (mockup §03).
    close: 'Close',
    webTitle: 'Load a web page',
    // One explanatory line, like the YouTube dialog — no footer.
    webSubtitle: 'The page becomes this tree\'s source; Syflo keeps a copy that reads offline.',
    webUrlLabel: 'Web address',
    webUrlPlaceholder: 'https://example.org/article',
    webLoad: 'Load',
    webNoText: 'No readable text found: the page is empty or needs a sign-in.',
    // Backend reason codes of POST /html-sources/from-url → one readable sentence.
    webError: (code: string): string => {
      const status = /^http-(\d{3})$/.exec(code);
      if (status) return `The page answered with an error (HTTP ${status[1]}).`;
      switch (code) {
        case 'blocked-local-address': return 'This address is on your own network and is never loaded.';
        case 'no-internet': return 'No internet connection.';
        case 'timeout': return 'The page took too long to answer.';
        case 'too-large': return 'The page is too large to save.';
        default: return code;
      }
    },
    webUploadInstead: 'Upload HTML file',
  },
  paperSearch: {
    title: 'Add a research paper',
    close: 'Close',
    subtitle: 'The imported PDF is attached to this chat.',
    placeholder: 'Search by title, author or topic…',
    search: 'Search',
    rateLimited: 'Search services are rate-limiting us. Wait a moment, then try again.',
    searching: 'Searching arXiv and OpenAlex…',
    noResults: 'No results.',
    cites: (count: string) => ` · ${count} cites`,
    openAccess: 'Open access',
    manualDownload: 'Manual download',
    paywalled: 'Paywalled',
    importButton: 'Import',
    importing: 'Importing…',
    openSourcePage: 'Open source page',
    manualHint: 'host blocks direct download — upload the PDF after saving it',
    viewPublisher: 'View publisher',
    noPdf: 'no PDF',
    searchFailed: 'Search failed',
    importFailed: 'Import failed',
  },
  youtubeSearch: {
    title: 'Add a YouTube transcript',
    close: 'Close',
    subtitle: "The transcript becomes this tree's source; the video itself is never downloaded.",
    placeholder: 'Search YouTube…',
    search: 'Search',
    searching: 'Searching YouTube…',
    noResults: 'No results.',
    add: 'Add',
    fetching: 'Fetching…',
    fetchingAttempt: (attempt: number, max: number) => `Attempt ${attempt} of ${max}…`,
    searchFailed: 'Search failed',
    importFailed: 'Import failed',
  },
  // Default name of each highlight color. These follow the App language
  // (user request 2026-08-06) — unlike every other string here they are only
  // a DEFAULT: a name the user typed in the popup's edit mode is stored
  // server-side and wins over the language, in every language.
  //
  // The five categories name the READING SITUATION a mark records, and they
  // are deliberately mutually exclusive (decision 2026-08-06). 'Question' was
  // rejected as the yellow label: every mark can be branched into a question,
  // so the word said nothing the color did not already say. 'unclear' (not
  // understood) versus 'doubt' (understood but not convinced) is the sharp
  // pair that replaces it.
  highlightLabels: {
    yellow: 'Unclear',
    green: 'Key point',
    blue: 'Definition',
    pink: 'Idea',
    orange: 'Doubt',
  },
  highlightsDrawer: {
    title: 'Highlights',
    close: 'Close highlights',
    all: 'All',
    // Filter chip for marks that carry a note (mockup-notes.html §02).
    withNote: 'With note',
    empty: 'No highlights yet — select text and right-click to highlight.',
    pdfSource: (page: number) => `PDF · p. ${page}`,
    // The video marks name their moment — the transcript's answer to a page
    // number (drawer, 2026-08-16).
    transcriptSource: (mark: string) => `Transcript · ${mark}`,
    chapterSource: (mark: string) => `Chapter · ${mark}`,
    chatSource: (title: string) => `Chat · ${title}`,
    htmlSource: (section: string | null) => (section ? `HTML · ${section}` : 'HTML'),
    // Locale der Datumsformatierung — folgt der App language.
    dateLocale: 'en-US',
  },
  modelPicker: {
    switchModel: (name: string) => `Switch model (${name})`,
    installedWithSize: (size: string) => `${size} · installed`,
    installed: 'Installed',
    thinking: 'Thinking',
    on: 'On',
    off: 'Off',
    manageModels: 'Manage models',
    ollamaRunning: 'Ollama · running locally',
    ollamaNotReachable: 'Ollama not reachable',
    // Footer status for cloud providers (ADR-0008).
    // Quota-cooldown badges (mockup-quota-states §06): the model stays
    // selectable (the backend skips it and fails over), the badge says when
    // it is expected back — clock time for daily limits, seconds otherwise.
    coolingInSeconds: (seconds: number) => `back in ${seconds} s`,
    // Grouped picker (mockup-model-flow §02–§04).
    localGroup: 'Local · Ollama',
    // G3 (mockup-onboarding-flow §07, chosen 2026-08-15): free providers
    // WITHOUT a key get their own group so the gap is visible without a nag.
    setupGroup: 'To set up',
    setupBadge: 'Set up',
    freeQuotaRequestsPerDay: (n: number) => `free · ${n} questions a day`,
    freeQuotaTokensPerDay: (n: number) => `free · ${n.toLocaleString('en-US')} tokens a day`,
    reserveHint: 'reserve once the daily limit is reached',
    freeProvidersCount: (have: number, total: number) =>
      `${have} of ${total} free providers set up`,
    // Six states, six words (mockup-onboarding-flow §02, 2026-08-15). The
    // group used to be one bucket called "not usable right now", which on a
    // fresh install read as "everything is broken" — nothing is broken there,
    // nothing is set up. Hence two groups, and a state for "we did not check".
    // Mid-line in a row's subline, so lower case — the group HEADING keeps its
    // capital (freeGroup). Same word, two positions, two spellings.
    freeCostWord: 'free',
    paidCostWord: 'needs billing',
    usableGroup: 'Usable now',
    unavailableGroup: 'Not usable right now',
    // The state an expired cooldown falls into. It must NOT turn green: the
    // wait is over, but nothing was measured. Only a successful call proves it.
    statusUnknown: 'Status unknown',
    statusUnknownTip: 'The wait is over, but nothing has been checked. The next question settles it.',
    dailyLimitLabel: (resetTime: string) => `daily limit · back at ${resetTime}`,
    noImages: "can't read images",
    noLongerAvailable: 'no longer available',
    ollamaRunningShort: 'Ollama running',
    ollamaNoVisionModel: 'Ollama running — no vision-capable model installed',
    cloudProvidersCount: (n: number) =>
      n === 1 ? '1 cloud provider set up' : `${n} cloud providers set up`,
    startOllamaHint: 'Start Ollama to answer locally',
    installVisionModelHint: 'Install a vision-capable model',
    // Grill 2026-10-27 (mockup-local-library §06 A): the picker only points.
    // §06 B (2026-10-31): the fact, not a verdict — the row is a door to Settings.
    recommendedHint: (name: string) => `${name} fits your machine`,
    pillCoolingTip: (model: string, when: string) =>
      `${model} is at its limit (${when}). Answers fail over to free models automatically.`,
    // Cost-tier groups (mockup-model-cost-tiers W2b, chosen 2026-07-30).
    freeGroup: 'Free',
    paidGroup: 'Requires billing',
    billingNeeded: 'Billing required',
  },
  floatingPopup: {
    definition: 'Definition',
    collapse: 'Collapse',
    copyText: 'Copy text',
    copiedTitle: 'Copied!',
    copiedAria: 'Copied',
    close: 'Close',
    loadingDefinition: 'Loading definition…',
    renameColors: 'Rename colors',
    highlightColor: 'Highlight color',
    cancel: 'Cancel',
    renameLabels: 'Rename labels',
    resetToDefault: 'Reset to default',
    labelFor: (color: string) => `Label for ${color}`,
    highlightAs: (label: string) => `Highlight as ${label}`,
    saveLabels: 'Save labels',
    askInChat: 'Ask in chat',
    openAsNewChat: 'Open as new chat',
    // Shown in place of openAsNewChat while the branch is being created —
    // the wait is the passage-title lookup (see chat/passageTitle.ts).
    creatingChat: 'Creating chat…',
    // An existing mark opened in the popup (design/mockup-highlight-popup-
    // full.html, variant B, 2026-11-20): the trash in the header, and the
    // footer offers the mark's own chat instead of a second branch.
    openLinkedChat: 'Open linked chat',
    deleteHighlight: 'Delete highlight',
  },
  // The question before a mark with a note or a linked chat is deleted
  // (mockup §02): the same anatomy as "Delete chat?" in the sidebar. Each
  // consequence line appears only when it applies.
  // The question before a note is deleted from its menu (user rule
  // 2026-11-22: every delete asks first).
  deleteNoteDialog: {
    title: 'Delete note?',
    removed: 'Will be permanently removed.',
    markStays: 'The highlight stays.',
    cancel: 'Cancel',
    delete: 'Delete',
  },
  deleteHighlightDialog: {
    title: 'Delete highlight?',
    removed: 'Will be permanently removed.',
    removedWithNote: 'Will be permanently removed, along with its note.',
    chatStays: 'The linked chat stays.',
    cancel: 'Cancel',
    delete: 'Delete',
  },
  // Citation card — the popup a clicked reference link opens
  // (design/mockup-paper-reference-links.html). The STATE lives in the door:
  // a paywalled work reads "No free PDF", one already imported reads
  // "Go to tree". No badge, no footnote.
  citationCard: {
    reference: (label: string) => `Reference ${label}`,
    referenceGeneric: 'Reference',
    notIdentified: 'from the page',
    alreadyATree: 'already a tree',
    // Bare number for the icon row — the icon and its label say what it is.
    citationCount: (n: number) => n.toLocaleString('en-US'),
    // Spelled out for the folded summary line, which has no icon beside it.
    citationCountLong: (n: number) => `${n.toLocaleString('en-US')} citations`,
    etAl: 'et al.',
    // Screen-reader labels for the icons that replace the "·" separators.
    yearLabel: 'Year',
    venueLabel: 'Published in',
    citationsLabel: 'Citations',
    openedAgo: 'already open in Syflo',
    openInSyflo: 'Open in Syflo',
    openInBrowser: 'Open in browser',
    // The silent web search (design/mockup-citation-card-standard.html § 04).
    // Only three sentences exist for it, and two of them are apologies —
    // when it works, the reader is meant to notice nothing at all.
    searchingFulltext: 'Looking for the full text…',
    noFulltextFound: 'No freely available full text found.',
    searchUnreachable: 'The web search is not reachable right now.',
    // The clock and the sentence shape come from the quota cooldown line in
    // the chat ("Rate limit reached — trying again in 18 s",
    // mockup-quota-states § 02): one countdown idiom for the whole app (user
    // decision 2026-08-11).
    //
    // "Search paused" and not "Too many requests": the reader is owed the
    // consequence, not the cause. Whose limit it was and which engine shut us
    // out is backstage — what they need to know is that Syflo stopped
    // looking, and starts again by itself in n seconds.
    searchRetryIn: (seconds: number) => `Search paused — resuming in ${seconds} s`,
    // W1 (design/mockup-onboarding-flow.html §06): the ask lands where a
    // search WOULD have run. No countdown here — waiting repairs an engine
    // that shut us out, never a search that was never set up.
    //
    // The wording follows §07's language rule: numbers and limits, never a
    // recommendation. "1000 searches a month free" is a fact the reader can
    // weigh; "recommended" would be us deciding for them.
    // Three short lines, not a paragraph (user report 2026-08-24: "it looks
    // like a lot of text now"). The first draft quoted the paper's title back
    // at the reader — but the title is already the card's own heading, two
    // centimetres above, so the sentence spent three of its four lines saying
    // nothing new.
    searchSetupTitle: 'No freely available full text found',
    searchSetupBody: 'A search key would let Syflo look for the PDF.',
    searchSetupFree: 'Tavily · 1000 searches a month, free',
    // Three named states, three sentences. Found in the running app
    // 2026-08-24: with a rejected key the card asked for "a search key" as if
    // none existed, so the obvious next move was to type the same wrong key
    // again.
    searchKeyRejectedTitle: 'The search key was rejected',
    searchKeyRejectedBody: 'Tavily did not accept the stored key.',
    searchQuotaTitle: 'Search allowance used up',
    searchQuotaBody: 'The 1000 searches for this month are used up — Tavily resets on the 1st.',
    searchSetupAddKey: 'Add a search key',
    searchSetupKeyLabel: 'Tavily API key',
    searchSetupKeyPlaceholder: 'tvly-…',
    searchSetupSave: 'Save and search',
    searchSetupSaving: 'Saving…',
    searchSetupGetKey: 'Get a free key',
    searchSetupScholar: 'Open in Google Scholar',
    goToTree: 'Go to tree',
    searchTheWeb: 'Search the web',
    loadingPaper: 'Loading paper…',
    downloadBlocked: 'The download was blocked. Save the PDF from the publisher and upload it into a new tree.',
    close: 'Close',
  },
  // Aktions-Menü eines bestehenden Highlights (PDF & Chat-Text) — war bis
  // 2026-07-25 hartkodiert englisch (Bug-Report). "Highlight" bleibt als
  // Fachwort auch im Deutschen stehen (CONTEXT.md-Glossar).
  // The one note field (components/NoteField.tsx, mockup-notes.html §01).
  // Right-click menu of a note (design/mockup-note-delete.html, 2026-11-21).
  noteMenu: {
    deleteNote: 'Delete note',
  },
  noteField: {
    placeholder: 'Note',
    ariaLabel: 'Note',
    startRecording: 'Dictate',
    stopRecording: 'Stop recording',
    transcribing: 'Transcribing…',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Saved',
    send: 'Send',
  },
  // All-notes page (mockup-notes.html §03): one page, grouped by tree.
  notesPage: {
    title: 'Notes',
    searchPlaceholder: 'Search notes',
    empty: 'No notes yet — pick a highlight color and write one, or type /note in a chat.',
    noMatches: 'No note matches.',
    freeNote: '/note',
    pdfSource: (page: number) => `PDF · p. ${page}`,
    transcriptSource: (mark: string) => `Transcript · ${mark}`,
    chapterSource: (mark: string) => `Chapter · ${mark}`,
    chatSource: (title: string) => `Chat · ${title}`,
    htmlSource: (section: string | null) => (section ? `HTML · ${section}` : 'HTML'),
    openNote: 'Open in chat',
    dateLocale: 'en-US',
  },
  pdfView: {
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    previousPage: 'Previous page',
    nextPage: 'Next page',
    loadError: (msg: string) => `Could not load PDF: ${msg}`,
    outline: 'Sections of this paper',
  },
  parentContext: {
    badge: 'parent chat',
    openChat: 'Open this chat',
  },
  mindMap: {
    mainTopic: 'Main Topic',
    noChats: 'No chats yet',
    // Placeholder for the node's second line while the finding is still
    // missing (mockup-mindmap-node-final.html §01).
    outcomePending: 'Outcome follows …',
    // Filter chips above the map — same wording as the highlights drawer.
    filterAll: 'All',
    filterHidden: (shown: number, total: number) => `${shown} / ${total} nodes shown`,
  },
  // Bookmark (ADR-0022, design/mockup-resume.html): the drag symbol in the
  // column heads, the line / margin mark with its note, and the card that
  // greets the learner on the next open.
  bookmark: {
    dragTip: 'Drag to where you stopped',
    jumpTip: 'Go to the bookmark',
    notePlaceholder: 'Note …',
    cardTitle: 'Bookmark',
    done: 'Done',
    save: 'Save',
    collapse: 'Collapse',
    // Three short lines, the lead in bold, no lesson title (you are in the
    // document already) and no sentence end (mockup-resume §11, 2026-12-15):
    // "12 questions · 35 minutes", "Last “…”", "6 branches to test".
    overviewQuestions: (_n: number, _title: string, minutes: number): string =>
      minutes > 0 ? ` · ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}` : '',
    overviewQuestionsLead: (n: number) => (n === 1 ? '1 question' : `${n} questions`),
    overviewLastLead: 'Last',
    overviewLast: (text: string) => ` “${text}”`,
    overviewDueLead: (n: number): string => (n === 1 ? '1 branch' : `${n} branches`),
    overviewDue: (_n: number, _due: number) => ' to test',
    test: (n: number) => `Test knowledge ${n}`,
    sidebarSection: 'Bookmarks',
    failed: (msg: string) => `Could not save the bookmark: ${msg}`,
  },
  // Learning map (ADR-0020, design/mockup-learning-map.html): the map's
  // header chips, the Lern-Coach column, cross links and the review round.
  learningMap: {
    marks: 'Marks',
    marksAll: 'All',
    links: 'Links',
    linksState: (fixed: number, fresh: number) => (fresh > 0 ? `${fixed} fixed · ${fresh} new` : `${fixed}`),
    proposeLinks: 'Suggest more',
    proposing: 'Looking…',
    noProposals: 'No new link found',
    linkConfirm: 'Right',
    linkReject: 'Discard',
    linkRemove: 'Remove link',
    // The side question a click on an arc puts into the composer.
    linkQuestion: (a: string, b: string) => `/btw How are “${a}” and “${b}” related?`,
    test: 'Test knowledge',
    roundOf: (at: number, total: number) => `${at} of ${total}`,
    endRound: 'End round',
    nothingToTest: 'Nothing to test yet — ask a question in a branch first.',
    coach: 'Learning coach',
    closeCoach: 'Close coach',
    resizeCoachColumn: 'Resize coach column',
    coachHint: (questions: number, branches: number) => `Knows your ${questions} questions and ${branches} findings, not the paper.`,
    chipUnsure: 'Where was I unsure?',
    chipPatterns: 'Which thinking patterns do I learn here?',
    chipTips: 'How do I learn better?',
    answerFrom: (date: string) => `Answer from ${date}`,
    askAgain: 'Ask again',
    composerPlaceholder: 'Ask about your learning …',
    thinking: 'Thinking …',
    coachFailed: (msg: string) => `The coach could not answer: ${msg}`,
    yourQuestions: 'Your questions:',
    noQuestions: 'none',
    quoteFrom: (text: string, date: string) => `“${text}” (${date})`,
    openBranch: 'Open branch',
    quizNow: (n: number) => (n === 1 ? 'Test 1 branch now' : `Test ${n} branches now`),
    // Review card under the node.
    yourQuestionFrom: (date: string) => `Your question from ${date}`,
    fromYourQuestion: (date: string) => `From your question of ${date}`,
    answerPlaceholder: 'Your answer …',
    verdictRight: 'Right in essence.',
    verdictPartial: 'Half of it.',
    verdictWrong: 'Not yet.',
    alsoSaid: (missing: string) => `Back then it also said: ${missing}`,
    next: 'Next',
    back: 'Back',
    skip: 'Skip',
    answerBackThen: 'Answer back then',
    thinkingPattern: 'Thinking pattern',
    receiptRight: 'Right · noted',
    receiptPattern: 'Pattern noted',
    dueToday: 'today',
    dueIn: (days: number) => (days === 1 ? '1 day' : `${days} days`),
    reviewFailed: (msg: string) => `Could not compare: ${msg}`,
    // The door on a chosen card (mockup-learning-map §16 A).
    toChat: 'To chat',
  },
  app: {
    newChatTitle: 'New Chat',
    // No "About:" prefix (user decision 2026-07-26): the sidebar tree reads
    // better when the selection itself is the provisional title; the
    // auto-title replaces it with a summary after the first answer anyway.
    aboutChatTitle: (word: string) => word,
    newTreeTitle: 'This chat tree already has a source',
    // Variant C (user choice 2026-08-15): the two sources are shown as cards,
    // current above new, instead of the title sitting inside a sentence. The
    // lead therefore ends on a colon and the "Start a new tree with … ?"
    // wrapper is gone — the confirm button already says what happens.
    newTreeLead: 'A tree holds exactly one source. The new one needs a tree of its own:',
    newTreeCurrent: 'In this tree',
    newTreeNext: 'In the new tree',
    // Kind labels under a source title. The channel/author is appended by the
    // caller when there is one.
    newTreeKindPdf: 'PDF',
    newTreeKindVideo: 'YouTube',
    newTreeKindHtml: 'HTML',
    newTreeUntitledPdf: 'Untitled PDF',
    cancel: 'Cancel',
    startNewTree: 'Start new tree',
    noDefinition: '(No definition returned)',
    unknownError: 'Unknown error',
    couldNotLoadDefinition: (msg: string) => `Could not load definition: ${msg}`,
    couldNotCreateChat: (msg: string) => `Could not create chat: ${msg} — is the backend running?`,
    chatFallbackLabel: 'chat',
    resizeMindMap: 'Resize mind map',
    resizeChatColumn: 'Resize chat column',
  },
};

export type Strings = typeof en;

const de: Strings = {
  settings: {
    title: 'Einstellungen',
    close: 'Schließen',
    loading: 'Einstellungen werden geladen…',
    tabs: {
      appearance: 'Erscheinungsbild',
      model: 'Modell',
      search: 'Websuche',
      language: 'Sprache',
      instructions: 'Anweisungen',
    },
    activeModelDot: 'Aktive Modell-Konfiguration',
    appearance: {
      theme: 'Farbschema',
      note: 'Farbschemata wirken sofort — keine Aktivierung nötig.',
    },
    language: {
      appLanguage: 'App-Sprache',
      dictation: 'Diktat',
      dictationBadge: 'Automatisch · Deutsch + Englisch',
      correction: 'Meine Fragen korrigieren',
      correctionAria: 'Meine Fragen vor dem Senden korrigieren',
    },
    instructions: {
      label: 'Eigene Anweisungen',
      switchAria: 'Eigene Anweisungen anwenden',
      switchOnTitle: 'Gilt für jede Chat-Antwort',
      switchOffTitle: 'Ausgeschaltet — der Text bleibt gespeichert',
      placeholder: 'z. B. Korrigiere nach jeder Antwort das Deutsch in meiner Nachricht und liste neue Vokabeln mit Artikel auf.',
      note: 'Wird mit jeder Chat-Antwort in allen Chat-Bäumen gesendet; deine Anweisungen haben Vorrang vor den eingebauten Stilregeln. Explain, Chat-Titel und Zusammenfassungen sind nicht betroffen. Der Schalter deaktiviert sie, ohne den Text zu löschen.',
    },
    model: {
      stepProvider: 'Provider',
      stepModel: 'Modell',
      stepModels: 'Modelle',
      stepApiKey: 'API-Schlüssel',
      providerLabels: {
        ollama: 'Ollama (lokal)',
        gemini: 'Gemini',
        groq: 'Groq',
        openai: 'OpenAI',
        anthropic: 'Claude',
      },
      dataNotes: {
        ollama: 'Chat-Daten bleiben auf diesem Gerät.',
        gemini: 'Anfragen gehen unter deinem eigenen Key an Google. Im kostenlosen Kontingent darf Google sie zur Produktverbesserung nutzen.',
        groq: 'Anfragen gehen unter deinem eigenen Key an Groq.',
        openai: 'Anfragen gehen unter deinem eigenen Key an OpenAI.',
        anthropic: 'Anfragen gehen unter deinem eigenen Key an Anthropic.',
      },
      costFree: 'Kostenlos',
      costPaid: 'Nutzungsbasiert',
      originCloud: 'Cloud',
      originLocal: 'Lokal',
      activeBadge: 'Aktiv',
      activeTitle: 'Wird gerade verwendet',
      keySaved: 'gespeichert',
      keyPlaceholderSet: '••••••••••',
      keyPlaceholderEmpty: 'sk-…',
      keyShow: 'API-Schlüssel anzeigen',
      keyHide: 'API-Schlüssel verbergen',
      keyRemove: 'Entfernen',
      keyNote: 'Dein Schlüssel bleibt in Syflos lokaler Datenbank auf diesem Gerät. Er wird an niemanden außer den Anbieter selbst gesendet — nie an Dritte, nie in Logs oder ins Repository, und nie zurück an diese Ansicht. Zum Prüfen eines gespeicherten Schlüssels: entfernen und neu einfügen.',
      keyGuides: {
        gemini: {
          title: 'Noch keinen API-Schlüssel?',
          body: 'Erstelle in etwa einer Minute einen Key im Google AI Studio — kostenloses Kontingent inklusive, keine Kreditkarte nötig.',
        },
        groq: {
          title: 'Noch keinen API-Schlüssel?',
          body: 'Erstelle in etwa einer Minute einen Key in der GroqCloud-Konsole — kostenloses Kontingent inklusive, keine Kreditkarte nötig.',
        },
        openai: {
          title: 'Noch keinen API-Schlüssel?',
          body: 'Du brauchst ein kostenloses OpenAI-Konto und 5 $ Startguthaben. Den Schlüssel zu erstellen dauert etwa eine Minute.',
        },
        anthropic: {
          title: 'Noch keinen API-Schlüssel?',
          body: 'Du brauchst ein Anthropic-Konto mit einem kleinen Guthaben auf console.anthropic.com. Den Schlüssel zu erstellen dauert etwa eine Minute.',
        },
      },
      textOnlyBadge: 'liest keine Bilder',
      tierFree: 'Kostenlos',
      tierPaid: 'Kostenpflichtig',
      tierFreeNote: (time: string) => `Reset ${time}`,
      tierPaidNote: 'nutzungsbasiert',
      tierTooltip:
        'Kostenlos heißt: ein kleines Tageskontingent deines Anbieters, ohne Kreditkarte. ' +
        'Richtest du später eine Abrechnung ein, läuft dasselbe Modell einfach weiter — dann pro Nutzung bezahlt. ' +
        'Dein API-Key bleibt derselbe.',
      billingNeeded: 'Abrechnung nötig',
      perDay: (n: number) => `${n} / Tag`,
      priceMTok: (usd: number) => `$${usd} / MTok`,
      usageTitle: 'Nutzung diesen Monat',
      usageEstimate: (usd: string) => `~${usd} $ geschätzt`,
      usageRequestsToday: (n: number, max?: number) =>
        max ? `${n} / ${max} Anfragen heute` : `${n} Anfragen heute`,
      usagePricesAsOf: (date: string) => `Preise vom ${date}`,
      guideCta: 'API-Schlüssel holen',
      guideWhat: 'Was du für 5 $ bekommst',
      guideMiniMessages: '~10.000 Nachrichten',
      guide4oMessages: '~500 Nachrichten',
      guidePricing: 'Alle Preise',
      refreshList: 'Modell-Liste aktualisieren',
      rowInstalled: 'Installiert',
      rowCanThink: ' · kann denken',
      ollamaUnreachable: 'Ollama ist unter localhost:11434 nicht erreichbar. Syflo startet es selbst, sobald es installiert ist — installiere Ollama, oder starte es selbst, wenn es an einem Ort liegt, den Syflo nicht findet.',
      installOllama: 'ollama.com öffnen',
      library: {
        hardwareLabel: 'Dein Rechner',
        hardwareUnified: 'Apple Silicon',
        hardwareNoGpu: 'keine GPU erkannt',
        hardwareVram: (gb: number) => `${gb} GB Grafikspeicher`,
        hardwareUnifiedGb: (gb: number) => `${gb} GB für Modelle nutzbar`,
        hardwareRam: (gb: number) => `${gb} GB RAM`,
        recommendedTitle: 'Empfohlen für diesen Rechner',
        downloadSize: (gb: number) => `${gb} GB Download`,
        fitsWindow: 'passt mit 32k-Fenster',
        needsGb: (gb: number) => `braucht ${gb} GB`,
        fitsNote: 'Läuft komplett auf der Grafikkarte — nichts verlässt das Gerät.',
        cpuNote: 'Das kleinste Modell. Es läuft auf dem Prozessor und antwortet deutlich langsamer als die Cloud.',
        download: 'Herunterladen',
        downloadAnyway: 'Trotzdem herunterladen',
        progress: (done: string, total: string) => `${done} von ${total}`,
        readyWindow: (k: number) => `bereit · ${k}k-Fenster`,
        readyNoWindow: 'bereit · Fenster nicht gesetzt',
        readyNote: 'Heruntergeladen und eingerichtet. Deine Antworten kommen weiter aus der Cloud, bis du umschaltest.',
        switchNow: 'Jetzt lokal antworten',
        installed: 'installiert',
        alsoFits: 'passt ebenfalls',
        recommendedBadge: 'Empfohlen',
        needsOllama: 'Dafür brauchst du Ollama.',
        linuxOneLiner: 'Auf Linux reicht eine Zeile im Terminal:',
        copy: 'Befehl kopieren',
        copied: 'Kopiert',
        afterInstall: 'Sobald Ollama läuft, wird daraus der Download-Knopf.',
        remove: (name: string) => `${name} entfernen`,
        downloadFailed: (why: string) => `Download fehlgeschlagen: ${why}`,
        removeFailed: (why: string) => `Modell konnte nicht entfernt werden: ${why}`,
        windowBadge: (k: number) => `${k}k-Fenster`,
        windowUnknown: 'Fenster noch nicht gemessen',
        setWindow: '32k-Fenster setzen',
        setWindowNote: 'Ein Paper braucht ein 32k-Fenster. Darunter schneidet Ollama das Dokument stillschweigend ab.',
        setWindowFailed: (why: string) => `Fenster konnte nicht gesetzt werden: ${why}`,
      },
    },
    search: {
      label: 'Websuche',
      removeKey: 'Schlüssel entfernen',
      keyLabel: 'Tavily-API-Schlüssel',
      keyPlaceholder: 'tvly-xxxxxxxx',
      keyMasked: 'tvly-••••••••',
      getKey: 'Kostenlosen Schlüssel holen',
      guideTitle: 'Kostenlosen Tavily-Schlüssel holen',
      guideBody:
        '1000 Suchen im Monat, keine Kreditkarte. Ohne Schlüssel antwortet Syflo nur aus dem Wissen des Modells und kann nicht nach dem PDF einer Referenz suchen, die das Paper nicht verlinkt.',
      storedAllowance: 'Dein freies Kontingent: 1000 Suchen im Monat, ~33 am Tag.',
    },
    footer: {
      activated: 'Aktiviert',
      needsKey: (label: string) => `Füge einen API-Schlüssel hinzu, um ${label} zu aktivieren`,
      clickActivate: 'Klicke auf Aktivieren, um deine Auswahl zu übernehmen',
      selectionActive: 'Aktuelle Auswahl ist aktiv',
      saved: 'Gespeichert',
      clickSave: 'Klicke auf Speichern, um deine Änderungen zu übernehmen',
      instructionsOn: 'Gilt für jede Chat-Antwort',
      instructionsOff: 'Anweisungen sind aus',
      save: 'Speichern',
      saving: 'Wird gespeichert…',
      activate: 'Aktivieren',
      activating: 'Wird aktiviert…',
      saveTitleDirty: 'Anweisungen speichern und anwenden',
      saveTitleClean: 'Keine Änderungen zu speichern',
      activateTitleNeedsKey: (label: string) => `Zuerst einen ${label}-API-Schlüssel eingeben`,
      activateTitleClean: 'Keine Änderungen zu aktivieren',
      activateTitleDirty: 'Konfiguration übernehmen und aktivieren',
    },
    sectionsAria: 'Einstellungsbereiche',
    errors: {
      saveFailed: 'Einstellungen konnten nicht gespeichert werden',
      saveInstructionsFailed: 'Anweisungen konnten nicht gespeichert werden',
      removeKeyFailed: 'API-Schlüssel konnte nicht entfernt werden',
    },
  },
  chatArea: {
    emptyTitle: 'Wie kann ich dir heute helfen?',
    emptySubtitle: 'Wähle einen Chat in der Seitenleiste oder starte einen neuen.',
    toggleHighlightsTitle: 'Alle Highlights dieses Baums anzeigen',
    highlightsButton: 'Highlights',
    branchedFrom: 'Branch aus ',
    emptyChatTitle: 'Beginne das Gespräch',
    emptyChatHint: 'Rechtsklicke ein beliebiges Wort in einer Antwort für eine Definition — oder öffne einen neuen Branch.',
    suggestOverview: 'Gib mir einen Überblick über den Inhalt.',
    suggestMeaning: 'Was bedeutet das hier?',
    scrollToLatest: 'Zur neuesten Nachricht springen',
    dropFiles: 'Dateien hier ablegen',
    attachmentsHeading: 'Anhänge',
    feedbackCommandDesc: 'Feedback oder eine Idee an das Syflo-Team senden',
    btwCommandDesc: 'Nebenfrage stellen — wird nicht in diesem Chat gespeichert',
    noteCommandDesc: 'Notiz zu diesem Chat festhalten',
    noteLineLabel: 'Notiz',
    noteLineEdit: 'Notiz bearbeiten',
    branchCommandDesc: 'Branch zu einem selbst getippten Thema öffnen',
    branchUnder: (title: string) => `unter ${title}`,
    branchTargetHeading: 'Branch anlegen unter',
    branchTargetChange: 'Ändern, wo der Branch angelegt wird',
    quoteFrom: (label: string) => `aus „${label}"`,
    removeQuote: 'Zitat entfernen',
    btwKeep: 'Im Chat behalten',
    btwBranch: 'Verzweigen',
    btwTimeout: 'Kein Modell hat rechtzeitig geantwortet. Frag noch einmal.',
    traceOpenBranch: 'Branch öffnen',
    traceMore: (n: number) => (n === 1 ? '1 weiteren Branch anzeigen' : `${n} weitere Branches anzeigen`),
    traceLess: 'Weniger anzeigen',
    traceBackTo: 'Abgezweigt in ',
    attach: 'Anhängen',
    menuMedia: 'Medien',
    menuFile: 'Datei hochladen',
    menuFileKinds: 'PDF, HTML',
    menuResearchPaper: 'Research paper',
    menuYouTubeTranscript: 'YouTube Transcript',
    menuWebpage: 'Webseite',
    uploadingPdf: 'Datei wird hochgeladen …',
    warmingUpLocalModel: 'Lokales Modell wird aufgewärmt …',
    placeholderAsk: 'Frag irgendetwas',
    placeholderAskQuote: 'Frag etwas dazu…',
    transcribing: 'Transkribiert…',
    startRecording: 'Aufnahme starten',
    stopRecording: 'Aufnahme stoppen',
    stopResponse: 'Antwort stoppen',
    send: 'Senden',
    recordingVolumeAria: 'Aufnahme-Lautstärke',
    rateLimited: (seconds: number) => `Rate-Limit erreicht — neuer Versuch in ${seconds} s`,
    retrying: 'Versuche erneut…',
    rateLimitScopeRequests: 'Anfragen',
    rateLimitScopeTokens: 'Tokens',
    rateLimitedScoped: (scope: string, model: string, seconds: number) =>
      `Minuten-Limit (${scope}) bei ${model} — weiter in ${seconds} s`,
    retryingOn: (model: string) => `Neuer Versuch bei ${model} läuft…`,
    overloadedWaiting: (provider: string, seconds: number, attempt: number, max: number) =>
      `${provider} ist überlastet — neuer Versuch in ${seconds} s (${attempt} von ${max})`,
    overloadedRetrying: (provider: string, attempt: number, max: number) =>
      `${provider} ist überlastet — neuer Versuch läuft (${attempt} von ${max})…`,
    failOverloaded: (provider: string) =>
      `${provider} ist überlastet — drei Versuche blieben ohne Antwort.`,
    truncated: 'Die Antwort brach mitten im Satz ab.',
    truncatedAtMark: (mark: string) => `Die Antwort brach mitten im Satz ab — zuletzt bei ${mark}.`,
    seamSuspect: 'Diese Antwort wurde aus zwei Teilen zusammengesetzt — an der Nahtstelle könnte etwas fehlen.',
    seamRegenerate: 'Antwort neu generieren',
    continueWriting: 'Weiterschreiben',
    failover: (fromLabel: string, toLabel: string, modelLabel: string) =>
      `Kontingent bei ${fromLabel} erschöpft — diese Antwort kommt von ${toLabel} (${modelLabel}).`,
    failoverSameProvider: (fromModelLabel: string, toModelLabel: string) =>
      `Kontingent bei ${fromModelLabel} erschöpft — diese Antwort kommt von ${toModelLabel}.`,
    failoverNoVision: (fromLabel: string, toLabel: string, modelLabel: string) =>
      `${fromLabel} kann keine Bilder lesen — diese Antwort kommt von ${toLabel} (${modelLabel}).`,
    failoverNoVisionSameProvider: (fromModelLabel: string, toModelLabel: string) =>
      `${fromModelLabel} kann keine Bilder lesen — diese Antwort kommt von ${toModelLabel}.`,
    failoverUnavailable: (fromLabel: string, toLabel: string, modelLabel: string) =>
      `${fromLabel} ist nicht mehr verfügbar — diese Antwort kommt von ${toLabel} (${modelLabel}).`,
    failoverUnavailableSameProvider: (fromModelLabel: string, toModelLabel: string) =>
      `${fromModelLabel} ist nicht mehr verfügbar — diese Antwort kommt von ${toModelLabel}.`,
    failoverStalled: (fromLabel: string, toLabel: string, modelLabel: string) =>
      `${fromLabel} hat nicht geantwortet — diese Antwort kommt von ${toLabel} (${modelLabel}).`,
    failoverStalledSameProvider: (fromModelLabel: string, toModelLabel: string) =>
      `${fromModelLabel} hat nicht geantwortet — diese Antwort kommt von ${toModelLabel}.`,
    quotaExhausted: 'Alle Cloud-Kontingente sind vorerst aufgebraucht.',
    retryLocal: 'Mit lokalem Modell antworten',
    retryLocalNote: 'Das lokale Modell kann deutlich langsamer sein.',
    quotaRetryAtTime: (time: string) => `Voraussichtlich wieder verfügbar ab ca. ${time} Uhr.`,
    retryCountdown: (seconds: number) => `Erneut versuchen (${seconds} s)`,
    quotaDaily: 'Das Tageskontingent der Cloud-Modelle ist aufgebraucht.',
    quotaMinute: 'Die Cloud-Modelle sind gerade an ihren Minuten-Limits.',
    quotaMinuteNote: 'Mehrere Fragen kurz nacheinander — auch Websuchen zählen als eigene Anfragen.',
    quotaTooLarge: 'Die Frage ist mit ihrem Kontext zu groß für die Cloud-Limits.',
    quotaBilling: (model: string) => `${model} hat ohne Abrechnung kein Kontingent.`,
    quotaBillingNote: 'Weitere freie Modelle und das lokale Modell stehen ebenfalls im Modell-Menü.',
    retryWithModel: (model: string) => `Mit ${model} antworten`,
    setUpBilling: 'Abrechnung einrichten',
    setUpBillingTip: 'Bezahlter Plan bei deinem Anbieter — dein API-Key in Syflo bleibt derselbe.',
    raiseLimit: 'Limit erhöhen',
    raiseLimitTip: 'Ein bezahlter Plan bei deinem Anbieter hebt die Limits deutlich an — dein API-Key in Syflo bleibt derselbe.',
    switchModelAction: 'Modell wechseln',
    switchModelTip: 'Ein Modell mit größerem Token-Budget schafft die Frage oft — die Badges im Menü zeigen, welches frei ist. Nach der Wahl wird diese Antwort sofort neu versucht.',
    failNoKey: (providerLabel: string) => `Für ${providerLabel} ist kein API-Key hinterlegt.`,
    failBadKey: (providerLabel: string) => `Der ${providerLabel}-API-Key wurde abgelehnt.`,
    addApiKey: 'API-Key hinterlegen',
    checkApiKey: 'API-Key prüfen',
    addApiKeyTip: 'Öffnet Einstellungen · Modelle. Nach dem Speichern beantwortet „Erneut versuchen" die Frage.',
    failNoVision: (modelLabel: string) => `${modelLabel} kann keine Bilder lesen.`,
    localVisionTip: (localModel: string) => `${localModel} versteht Bilder.`,
    switchModelVisionTip: 'Im Menü steht bei Modellen ohne Bildverständnis „liest keine Bilder". Nach der Wahl wird diese Antwort sofort neu versucht.',
    removeImageFootnote: 'Oder entferne das Bild aus der Frage und sende sie erneut.',
    visionChipWarning: (model: string) => `${model} liest keine Bilder`,
    visionSwitchTitle: 'Zum Lesen des Bildes braucht Syflo ein anderes Modell.',
    visionSwitchAction: (model: string) => `Auf ${model} wechseln`,
    visionRemoveImage: 'Bild entfernen',
    visionNoneTitle: 'Noch kein Modell, das Bilder liest',
    visionNoneBody: 'Deine eingerichteten Modelle verstehen nur Text. Bilder lesen können:',
    visionSetupBadge: 'Einrichten',
    visionLoadBadge: 'Laden',
    visionAskAnyway: 'Bild entfernen und trotzdem fragen',
    visionCloudRow: (requestsPerDay: number) =>
      `kostenlos · ${requestsPerDay} Fragen am Tag · Schlüssel holen`,
    visionLocalRow: (size: string) => `lokal · privat · ${size} laden`,
    freeProviderOffer: (label: string, quota: string) =>
      `Mit einem ${label}-Schlüssel könntest du sofort weiterarbeiten — ${quota}, kostenlos.`,
    freeProviderNoImagesNote: (label: string) => `${label} liest allerdings keine Bilder.`,
    freeProviderAddAction: (label: string) => `${label} hinzufügen`,
    freeProviderWait: 'Bis morgen warten',
    firstRunBanner: 'Noch kein Modell',
    firstRunBannerAction: 'in 1 Minute einrichten',
    firstRunPillLabel: 'Modell einrichten',
    firstRunSendTip: 'Zum Antworten fehlt noch ein Modell — wähle zuerst einen Weg',
    failNetwork: 'Keine Verbindung zum Syflo-Backend.',
    networkFootnote: 'Läuft Syflo noch? Im Zweifel die App neu starten.',
    failLocalMissing: (modelName: string) => `Das lokale Modell ${modelName} ist nicht installiert.`,
    checkInSettings: 'In den Einstellungen prüfen',
    retryCloud: (modelLabel: string) => `Mit ${modelLabel} antworten`,
    retryCloudTip: (providerLabel: string) =>
      `Verlässt den privaten Modus für diese eine Antwort — Frage und Paper-Kontext gehen an ${providerLabel}.`,
    installPrefix: 'Installieren: ',
    installSuffix: ' im Terminal.',
    failLocalUnreachable: 'Ollama ist nicht erreichbar.',
    unanswered: 'Ohne Antwort geblieben.',
    resend: 'Erneut senden',
  },
  messageBubble: {
    openAtTime: 'Video an dieser Stelle öffnen',
    thinking: 'Denkt nach…',
    thoughtFor: (duration: string) => `Hat ${duration} nachgedacht`,
    thoughts: 'Gedanken',
    interrupted: 'Unterbrochen',
    failed: 'Die Antwort konnte nicht erzeugt werden.',
    retry: 'Erneut versuchen',
    reask: 'Anders stellen',
    reaskSubmit: 'Neu fragen',
    reaskCancel: 'Abbrechen',
    reaskAriaLabel: 'Umformulierte Frage',
    reaskHighlightsLost: (n: number) =>
      n === 1 ? '1 Highlight geht verloren' : `${n} Highlights gehen verloren`,
    correction: 'Korrektur',
    correcting: 'Korrektur',
    queuedNext: 'Wartet — als Nächstes dran',
    queued: (ahead: number) =>
      ahead === 1 ? 'Wartet — 1 Anfrage davor' : `Wartet — ${ahead} Anfragen davor`,
    nowAnswering: (question: string) => `Gerade dran: „${question}…“`,
    quoteJumpTitle: 'Zur Quelle dieses Zitats springen',
    sources: 'Quellen',
    searchWish: {
      title: 'Ohne Websuche beantwortet',
      body: (query: string) => `Syflo wollte „${query}" nachsehen.`,
      offer: 'Ein kostenloser Tavily-Schlüssel schaltet die Websuche frei.',
      allowance: 'Kostenlos · 1000 im Monat, ~33 am Tag',
      rejectedTitle: 'Der Such-Schlüssel wurde abgelehnt',
      rejectedBody: 'Tavily hat den gespeicherten Schlüssel nicht akzeptiert — es hat niemand nachgesehen.',
      replaceKey: 'Schlüssel ersetzen',
      quotaTitle: 'Such-Kontingent aufgebraucht',
      quotaBody: 'Die 1000 Suchen dieses Monats sind weg — Tavily setzt am 1. zurück.',
      addKey: 'Such-Schlüssel hinzufügen',
      keyTitle: 'Tavily-Schlüssel einfügen',
      keyBody: 'wird nur auf diesem Rechner gespeichert',
      keyEffect: 'Syflo fragt gleich neu und sucht danach, wann immer eine Antwort es braucht.',
      keyLabel: 'Tavily-API-Schlüssel',
      keyPlaceholder: 'tvly-xxxxxxxx',
      save: 'Speichern & neu fragen',
      saving: 'Wird gespeichert …',
      getKey: 'Kostenlosen Schlüssel auf tavily.com holen',
      dismiss: 'Ausblenden',
      savedTitle: 'Such-Schlüssel gespeichert',
      savedAsking: 'Frage läuft unten neu …',
      savedDone: 'unten neu gefragt.',
      savedAside: 'Die Websuche bleibt für alle künftigen Antworten aktiv.',
    },
    assistantThinking: 'Der Assistent denkt nach',
    tipLabel: 'Tipp: ',
  },
  attachmentChip: {
    renameAlias: 'Alias umbenennen',
    remove: 'Entfernen',
    clickToRename: (alias: string) => `${alias} — zum Umbenennen klicken`,
  },
  questionNav: {
    buttonLabel: (n: number) => `${n} Fragen`,
    buttonTitle: 'Alle Fragen in diesem Chat',
    popoverHeading: 'Fragen in diesem Chat',
    previous: 'Vorherige Frage (Alt+↑)',
    next: 'Nächste Frage (Alt+↓)',
  },
  sidebar: {
    expand: 'Seitenleiste ausklappen',
    collapse: 'Seitenleiste einklappen',
    newChat: 'Neuer Chat',
    settings: 'Einstellungen',
    openSettings: 'Einstellungen öffnen',
    feedback: 'Feedback',
    openFeedback: 'Feedback senden',
    switchToMindMap: 'Zur Mind Map wechseln',
    switchToChat: 'Zum Chat wechseln',
    switchToNotes: 'Alle Notizen anzeigen',
    switchNotesToChat: 'Zurück zum Chat',
    notesHeading: 'Notizen',
    noNotes: 'Noch keine Notizen — wähle eine Highlight-Farbe und schreib eine, oder tippe /note in einem Chat.',
    rename: 'Umbenennen',
    delete: 'Löschen',
    deleteChatTitle: 'Chat löschen?',
    deleteChatSubject: (title: string) => `„${title}"`,
    deleteChatConsequence: 'Wird endgültig entfernt, zusammen mit allen daraus entstandenen Branches.',
    deleteFailed: 'Der Chat konnte nicht gelöscht werden. Läuft das Backend?',
    cancel: 'Abbrechen',
    deleting: 'Wird gelöscht…',
    retry: 'Erneut versuchen',
    noChats: 'Noch keine Chats',
    allChats: 'Alle Chats',
    pinned: 'Angepinnt',
    pin: 'Chat anpinnen',
    unpin: 'Nicht mehr anpinnen',
    timeline: 'Verlauf',
    newCategory: 'Neue Kategorie',
    newSubcategory: 'Neue Unterkategorie',
    renameCategory: 'Umbenennen',
    deleteCategory: 'Kategorie löschen',
    deleteCategoryNote: (count: number) => count === 1
      ? 'Der Chat bleibt und kehrt in seinen Datums-Abschnitt zurück.'
      : `Die ${count} Chats bleiben und kehren in ihre Datums-Abschnitte zurück.`,
    deleteCategoryTitle: 'Kategorie löschen?',
    deleteCategorySubject: (name: string) => `„${name}"`,
    deleteCategoryConsequence: (count: number) => count === 0
      ? 'Wird endgültig entfernt. Sie enthält keine Chats.'
      : count === 1
        ? 'Wird endgültig entfernt. Der Chat darin bleibt und kehrt in seinen Datums-Abschnitt zurück.'
        : `Wird endgültig entfernt. Die ${count} Chats darin bleiben und kehren in ihre Datums-Abschnitte zurück.`,
    categoryOptions: 'Kategorie-Optionen',
    categoryNamePlaceholder: 'Name der Kategorie',
    moveToCategory: 'In Kategorie verschieben',
    categoryItself: (name: string) => `${name} selbst`,
    removeFromCategory: 'Aus der Kategorie nehmen',
    responseInProgress: 'Antwort wird generiert',
    queuedInQueue: 'Frage wartet in der Warteschlange',
    groups: {
      'Today': 'Heute',
      'Yesterday': 'Gestern',
      'This week': 'Diese Woche',
      'Last week': 'Letzte Woche',
      'This month': 'Diesen Monat',
      'Older': 'Älter',
    },
  },
  feedback: {
    title: 'Feedback senden',
    kindBug: 'Fehler',
    kindIdea: 'Idee',
    kindQuestion: 'Frage',
    placeholder: 'Was ist passiert, oder was würde helfen?',
    attachmentHint: 'Bilder und Videos werden noch nicht unterstützt — bitte beschreibe das Problem detailliert.',
    emailLabel: 'Deine E-Mail (optional — nur für eine Antwort)',
    emailPlaceholder: 'du@beispiel.de',
    cancel: 'Abbrechen',
    send: 'Senden',
    sending: 'Wird gesendet…',
    sent: 'Feedback gesendet — danke!',
    error: 'Feedback konnte nicht gesendet werden. Bitte versuche es erneut.',
    errorIssueLink: 'Stattdessen ein GitHub-Issue öffnen',
    close: 'Schließen',
  },
  videoPane: {
    chapters: 'Kapitel',
    transcript: 'Transcript',
    watchOnYouTube: 'Auf YouTube ansehen',
    noChaptersTitle: 'Noch keine Kapitel',
    noChaptersBody:
      'Die Kapitel sind die Abschnitte der Video overview. Sie entstehen aus der Antwort — sobald sie da ist, stehen sie hier.',
    chaptersWriting: 'Die Übersicht wird geschrieben …',
    chaptersCut: 'Die Übersicht brach ab',
    chaptersCutAtMark: (mark: string) => `Die Übersicht brach bei ${mark} ab`,
    chaptersShortAtMark: (mark: string) => `Die Übersicht endet bei ${mark}`,
    chaptersCutBody: (duration: string) =>
      `Von ${duration} Minuten ist bisher nur ein Teil gegliedert.`,
    continueOverview: 'Weiterschreiben',
    embedBlockedTitle: 'Dieses Video lässt sich in Syflo nicht abspielen',
    embedBlockedBody:
      'Der Kanal hat das Einbetten deaktiviert. Das Transcript hängt trotzdem am Baum — Übersicht und alle Fragen funktionieren wie gewohnt; nur das Bild muss auf YouTube aufgehen.',
    jumpTo: (mark: string) => `Zu ${mark} springen`,
  },
  htmlPane: {
    kind: 'HTML',
    subtitle: (sections: number, frozen: boolean) =>
      `HTML · ${sections} ${sections === 1 ? 'Abschnitt' : 'Abschnitte'}${frozen ? ' · vollständig eingefroren' : ''}`,
    outline: 'Gliederung',
    outlineEmpty: 'Diese Seite hat keine Überschriften',
    unfrozenBadge: (n: number) => `${n} offen`,
    unfrozenTitle: 'Nicht eingefroren',
    retry: 'Erneut versuchen',
    loading: 'Seite wird geöffnet …',
    loadFailed: 'Die Seite konnte nicht geöffnet werden',
    frameTitle: (title: string) => `HTML-Quelle: ${title}`,
    reason: (reason: string) => {
      switch (reason) {
        case 'no-internet': return 'kein Internet';
        case 'timeout': return 'Zeitüberschreitung';
        case 'too-large': return 'zu groß';
        case 'blocked-local-address': return 'lokale Adresse gesperrt';
        default: return /^http-(\d+)$/.test(reason) ? `HTTP ${reason.slice(5)}` : reason;
      }
    },
    resourceLine: (url: string, reason: string) => `${url}: ${reason}`,
    cardTitle: (n: number) => `${n} ${n === 1 ? 'Ressource' : 'Ressourcen'} nicht eingefroren`,
    close: 'Schließen',
    webTitle: 'Webseite laden',
    webSubtitle: 'Die Seite wird zur Quelle dieses Baums; Syflo behält eine Kopie, die auch offline lesbar ist.',
    webUrlLabel: 'Adresse der Webseite',
    webUrlPlaceholder: 'https://example.org/artikel',
    webLoad: 'Laden',
    webNoText: 'Kein lesbarer Text gefunden: Die Seite ist leer oder verlangt eine Anmeldung.',
    webError: (code: string): string => {
      const status = /^http-(\d{3})$/.exec(code);
      if (status) return `Die Seite antwortet mit einem Fehler (HTTP ${status[1]}).`;
      switch (code) {
        case 'blocked-local-address': return 'Diese Adresse liegt in deinem eigenen Netzwerk und wird nie geladen.';
        case 'no-internet': return 'Keine Internetverbindung.';
        case 'timeout': return 'Die Seite antwortet zu langsam.';
        case 'too-large': return 'Die Seite ist zu groß zum Speichern.';
        default: return code;
      }
    },
    webUploadInstead: 'HTML-Datei hochladen',
  },
  paperSearch: {
    title: 'Research paper hinzufügen',
    close: 'Schließen',
    subtitle: 'Das importierte PDF wird an diesen Chat angehängt.',
    placeholder: 'Nach Titel, Autor oder Thema suchen…',
    search: 'Suchen',
    rateLimited: 'Die Suchdienste bremsen uns gerade aus — warte einen Moment und versuch es dann erneut.',
    searching: 'Suche in arXiv und OpenAlex…',
    noResults: 'Keine Treffer.',
    cites: (count: string) => ` · ${count} Zitationen`,
    openAccess: 'Open Access',
    manualDownload: 'Manueller Download',
    paywalled: 'Paywall',
    importButton: 'Importieren',
    importing: 'Wird importiert…',
    openSourcePage: 'Quellseite öffnen',
    manualHint: 'Der Host blockiert den direkten Download — speichere das PDF und lade es dann hoch',
    viewPublisher: 'Zum Verlag',
    noPdf: 'kein PDF',
    searchFailed: 'Suche fehlgeschlagen',
    importFailed: 'Import fehlgeschlagen',
  },
  youtubeSearch: {
    title: 'YouTube transcript hinzufügen',
    close: 'Schließen',
    subtitle: 'Das Transcript wird zur Quelle dieses Baums; das Video selbst wird nie heruntergeladen.',
    placeholder: 'YouTube durchsuchen…',
    search: 'Suchen',
    searching: 'Suche auf YouTube…',
    noResults: 'Keine Treffer.',
    add: 'Hinzufügen',
    fetching: 'Wird geholt…',
    fetchingAttempt: (attempt: number, max: number) => `Versuch ${attempt} von ${max} …`,
    searchFailed: 'Suche fehlgeschlagen',
    importFailed: 'Import fehlgeschlagen',
  },
  // Nur Voreinstellung — eine eigene Umbenennung gewinnt (siehe EN-Hälfte).
  highlightLabels: {
    yellow: 'Unklar',
    green: 'Kernaussage',
    blue: 'Definition',
    pink: 'Idee',
    orange: 'Zweifel',
  },
  highlightsDrawer: {
    title: 'Highlights',
    close: 'Highlights schließen',
    all: 'Alle',
    withNote: 'Mit Notiz',
    empty: 'Noch keine Highlights — markiere Text und rechtsklicke, um zu highlighten.',
    pdfSource: (page: number) => `PDF · S. ${page}`,
    transcriptSource: (mark: string) => `Transcript · ${mark}`,
    chapterSource: (mark: string) => `Kapitel · ${mark}`,
    chatSource: (title: string) => `Chat · ${title}`,
    htmlSource: (section: string | null) => (section ? `HTML · ${section}` : 'HTML'),
    dateLocale: 'de-DE',
  },
  modelPicker: {
    switchModel: (name: string) => `Modell wechseln (${name})`,
    installedWithSize: (size: string) => `${size} · installiert`,
    installed: 'Installiert',
    thinking: 'Thinking',
    on: 'An',
    off: 'Aus',
    manageModels: 'Modelle verwalten',
    ollamaRunning: 'Ollama · läuft lokal',
    ollamaNotReachable: 'Ollama nicht erreichbar',
    coolingInSeconds: (seconds: number) => `in ${seconds} s`,
    localGroup: 'Lokal · Ollama',
    setupGroup: 'Noch einzurichten',
    setupBadge: 'Einrichten',
    freeQuotaRequestsPerDay: (n: number) => `kostenlos · ${n} Fragen am Tag`,
    freeQuotaTokensPerDay: (n: number) => `kostenlos · ${n.toLocaleString('de-DE')} Token am Tag`,
    reserveHint: 'Reserve, wenn das Tageslimit erreicht ist',
    freeProvidersCount: (have: number, total: number) =>
      `${have} von ${total} Gratis-Anbietern eingerichtet`,
    freeCostWord: 'kostenlos',
    paidCostWord: 'Abrechnung nötig',
    usableGroup: 'Jetzt nutzbar',
    unavailableGroup: 'Gerade nicht nutzbar',
    statusUnknown: 'Status unbekannt',
    statusUnknownTip: 'Die Wartezeit ist vorbei, geprüft wurde nichts. Die nächste Frage klärt es.',
    dailyLimitLabel: (resetTime: string) => `Tageslimit · zurück um ${resetTime}`,
    noImages: 'liest keine Bilder',
    noLongerAvailable: 'nicht mehr verfügbar',
    ollamaRunningShort: 'Ollama läuft',
    ollamaNoVisionModel: 'Ollama läuft — kein Bild-fähiges Modell installiert',
    cloudProvidersCount: (n: number) =>
      n === 1 ? '1 Cloud-Anbieter eingerichtet' : `${n} Cloud-Anbieter eingerichtet`,
    startOllamaHint: 'Ollama starten, um lokal zu antworten',
    installVisionModelHint: 'Bild-fähiges Modell installieren',
    recommendedHint: (name: string) => `${name} passt zu deinem Rechner`,
    pillCoolingTip: (model: string, when: string) =>
      `${model} ist am Limit (${when}). Antworten weichen automatisch auf freie Modelle aus.`,
    freeGroup: 'Kostenlos',
    paidGroup: 'Kostenpflichtig',
    billingNeeded: 'Abrechnung nötig',
  },
  floatingPopup: {
    definition: 'Definition',
    collapse: 'Einklappen',
    copyText: 'Text kopieren',
    copiedTitle: 'Kopiert!',
    copiedAria: 'Kopiert',
    close: 'Schließen',
    loadingDefinition: 'Definition wird geladen…',
    renameColors: 'Farben umbenennen',
    highlightColor: 'Highlight-Farbe',
    cancel: 'Abbrechen',
    renameLabels: 'Labels umbenennen',
    resetToDefault: 'Auf Standard zurücksetzen',
    labelFor: (color: string) => `Label für ${color}`,
    highlightAs: (label: string) => `Highlight als ${label}`,
    saveLabels: 'Labels speichern',
    // Domänenbegriff (CONTEXT.md) — bleibt auch im Deutschen englisch.
    askInChat: 'Ask in chat',
    openAsNewChat: 'Als neuen Chat öffnen',
    creatingChat: 'Chat wird erstellt …',
    openLinkedChat: 'Verknüpften Chat öffnen',
    deleteHighlight: 'Highlight löschen',
  },
  deleteNoteDialog: {
    title: 'Notiz löschen?',
    removed: 'Wird endgültig entfernt.',
    markStays: 'Das Highlight bleibt.',
    cancel: 'Abbrechen',
    delete: 'Löschen',
  },
  deleteHighlightDialog: {
    title: 'Highlight löschen?',
    removed: 'Wird endgültig entfernt.',
    removedWithNote: 'Wird endgültig entfernt, zusammen mit der Notiz.',
    chatStays: 'Der verknüpfte Chat bleibt.',
    cancel: 'Abbrechen',
    delete: 'Löschen',
  },
  citationCard: {
    reference: (label: string) => `Referenz ${label}`,
    referenceGeneric: 'Referenz',
    notIdentified: 'aus dem Text',
    alreadyATree: 'bereits ein Baum',
    citationCount: (n: number) => n.toLocaleString('de-DE'),
    citationCountLong: (n: number) => `${n.toLocaleString('de-DE')} Zitationen`,
    etAl: 'u.\u202fa.',
    yearLabel: 'Jahr',
    venueLabel: 'Erschienen in',
    citationsLabel: 'Zitationen',
    openedAgo: 'bereits in Syflo geöffnet',
    openInSyflo: 'In Syflo öffnen',
    openInBrowser: 'Im Browser öffnen',
    searchingFulltext: 'Volltext wird gesucht …',
    noFulltextFound: 'Kein frei verfügbarer Volltext gefunden.',
    searchUnreachable: 'Die Websuche ist gerade nicht erreichbar.',
    searchRetryIn: (seconds: number) => `Suche pausiert — weiter in ${seconds} s`,
    searchSetupTitle: 'Kein freier Volltext gefunden',
    searchSetupBody: 'Mit einem Such-Schlüssel kann Syflo nach dem PDF suchen.',
    searchSetupFree: 'Tavily · 1000 Suchen im Monat, kostenlos',
    searchKeyRejectedTitle: 'Der Such-Schlüssel wurde abgelehnt',
    searchKeyRejectedBody: 'Tavily hat den gespeicherten Schlüssel nicht akzeptiert.',
    searchQuotaTitle: 'Such-Kontingent aufgebraucht',
    searchQuotaBody: 'Die 1000 Suchen dieses Monats sind aufgebraucht — Tavily setzt am 1. zurück.',
    searchSetupAddKey: 'Such-Schlüssel hinzufügen',
    searchSetupKeyLabel: 'Tavily-API-Schlüssel',
    searchSetupKeyPlaceholder: 'tvly-…',
    searchSetupSave: 'Speichern und suchen',
    searchSetupSaving: 'Wird gespeichert …',
    searchSetupGetKey: 'Kostenlosen Schlüssel holen',
    searchSetupScholar: 'Bei Google Scholar öffnen',
    goToTree: 'Zum Baum',
    searchTheWeb: 'Im Web suchen',
    loadingPaper: 'Paper wird geladen …',
    downloadBlocked: 'Der Download wurde blockiert. Speichere das PDF beim Verlag und lade es in einen neuen Baum hoch.',
    close: 'Schließen',
  },
  noteMenu: {
    deleteNote: 'Notiz löschen',
  },
  noteField: {
    placeholder: 'Notiz',
    ariaLabel: 'Notiz',
    startRecording: 'Diktieren',
    stopRecording: 'Aufnahme beenden',
    transcribing: 'Wird erkannt…',
    save: 'Sichern',
    saving: 'Wird gesichert…',
    saved: 'Gesichert',
    send: 'Senden',
  },
  notesPage: {
    title: 'Notizen',
    searchPlaceholder: 'Notizen durchsuchen',
    empty: 'Noch keine Notizen — wähle eine Highlight-Farbe und schreib eine, oder tippe /note in einem Chat.',
    noMatches: 'Keine Notiz passt.',
    freeNote: '/note',
    pdfSource: (page: number) => `PDF · S. ${page}`,
    transcriptSource: (mark: string) => `Transcript · ${mark}`,
    chapterSource: (mark: string) => `Kapitel · ${mark}`,
    chatSource: (title: string) => `Chat · ${title}`,
    htmlSource: (section: string | null) => (section ? `HTML · ${section}` : 'HTML'),
    openNote: 'Im Chat öffnen',
    dateLocale: 'de-DE',
  },
  pdfView: {
    zoomOut: 'Verkleinern',
    zoomIn: 'Vergrößern',
    previousPage: 'Vorherige Seite',
    nextPage: 'Nächste Seite',
    loadError: (msg: string) => `PDF konnte nicht geladen werden: ${msg}`,
    outline: 'Abschnitte dieses Papers',
  },
  parentContext: {
    badge: 'Elternchat',
    openChat: 'Diesen Chat öffnen',
  },
  mindMap: {
    mainTopic: 'Hauptthema',
    noChats: 'Noch keine Chats',
    outcomePending: 'Ergebnis folgt …',
    filterAll: 'Alle',
    filterHidden: (shown: number, total: number) => `${shown} / ${total} Knoten sichtbar`,
  },
  bookmark: {
    dragTip: 'Dorthin ziehen, wo du aufgehört hast',
    jumpTip: 'Zum Lesezeichen',
    notePlaceholder: 'Notiz …',
    cardTitle: 'Lesezeichen',
    done: 'Erledigt',
    save: 'Speichern',
    collapse: 'Zuklappen',
    overviewQuestions: (_n: number, _title: string, minutes: number): string =>
      minutes > 0 ? ` · ${minutes} ${minutes === 1 ? 'Minute' : 'Minuten'}` : '',
    overviewQuestionsLead: (n: number) => (n === 1 ? '1 Frage' : `${n} Fragen`),
    overviewLastLead: 'Zuletzt',
    overviewLast: (text: string) => ` „${text}“`,
    overviewDueLead: (n: number): string => (n === 1 ? '1 Zweig' : `${n} Zweige`),
    overviewDue: (_n: number, _due: number) => ' zu testen',
    test: (n: number) => `Wissen testen ${n}`,
    sidebarSection: 'Lesezeichen',
    failed: (msg: string) => `Lesezeichen nicht gespeichert: ${msg}`,
  },
  learningMap: {
    marks: 'Markierungen',
    marksAll: 'Alle',
    links: 'Verbindungen',
    linksState: (fixed: number, fresh: number) => (fresh > 0 ? `${fixed} fest · ${fresh} neu` : `${fixed}`),
    proposeLinks: 'Weitere vorschlagen',
    proposing: 'Suche …',
    noProposals: 'Keine neue Verbindung gefunden',
    linkConfirm: 'Stimmt',
    linkReject: 'Verwerfen',
    linkRemove: 'Verbindung entfernen',
    linkQuestion: (a: string, b: string) => `/btw Wie hängen „${a}“ und „${b}“ zusammen?`,
    test: 'Wissen testen',
    roundOf: (at: number, total: number) => `${at} von ${total}`,
    endRound: 'Runde beenden',
    nothingToTest: 'Noch nichts zu testen – stell zuerst eine Frage in einem Zweig.',
    coach: 'Lern-Coach',
    closeCoach: 'Coach schließen',
    resizeCoachColumn: 'Coach-Spalte anpassen',
    coachHint: (questions: number, branches: number) => `Kennt deine ${questions} Fragen und ${branches} Ergebnisse, nicht das Paper.`,
    chipUnsure: 'Wo war ich unsicher?',
    chipPatterns: 'Welche Denkmuster lerne ich hier?',
    chipTips: 'Wie lerne ich besser?',
    answerFrom: (date: string) => `Antwort vom ${date}`,
    askAgain: 'Neu fragen',
    composerPlaceholder: 'Frag zu deinem Lernen …',
    thinking: 'Denkt nach …',
    coachFailed: (msg: string) => `Der Coach konnte nicht antworten: ${msg}`,
    yourQuestions: 'Deine Fragen:',
    noQuestions: 'keine',
    quoteFrom: (text: string, date: string) => `„${text}“ (${date})`,
    openBranch: 'Zweig öffnen',
    quizNow: (n: number) => (n === 1 ? 'Jetzt 1 Zweig abfragen' : `Jetzt ${n} Zweige abfragen`),
    yourQuestionFrom: (date: string) => `Deine Frage vom ${date}`,
    fromYourQuestion: (date: string) => `Aus deiner Frage vom ${date}`,
    answerPlaceholder: 'Deine Antwort …',
    verdictRight: 'Im Kern richtig.',
    verdictPartial: 'Die Hälfte.',
    verdictWrong: 'Noch nicht.',
    alsoSaid: (missing: string) => `Damals kam noch dazu: ${missing}`,
    next: 'Weiter',
    back: 'Zurück',
    skip: 'Überspringen',
    answerBackThen: 'Antwort damals',
    thinkingPattern: 'Denkmuster',
    receiptRight: 'Richtig · gemerkt',
    receiptPattern: 'Denkmuster gemerkt',
    dueToday: 'heute',
    dueIn: (days: number) => (days === 1 ? '1 Tag' : `${days} Tage`),
    reviewFailed: (msg: string) => `Vergleich nicht möglich: ${msg}`,
    toChat: 'Zum Chat',
  },
  app: {
    newChatTitle: 'Neuer Chat',
    // Kein „Über:"-Präfix (Nutzerentscheidung 2026-07-26) — siehe EN-Hälfte.
    aboutChatTitle: (word: string) => word,
    newTreeTitle: 'Dieser Chat-Baum hat bereits eine Quelle',
    newTreeLead: 'Ein Baum hält genau eine Quelle. Für die neue braucht es einen eigenen Baum:',
    newTreeCurrent: 'In diesem Baum',
    newTreeNext: 'Im neuen Baum',
    newTreeKindPdf: 'PDF',
    newTreeKindVideo: 'YouTube',
    newTreeKindHtml: 'HTML',
    newTreeUntitledPdf: 'PDF ohne Titel',
    cancel: 'Abbrechen',
    startNewTree: 'Neuen Baum starten',
    noDefinition: '(Keine Definition erhalten)',
    unknownError: 'Unbekannter Fehler',
    couldNotLoadDefinition: (msg: string) => `Definition konnte nicht geladen werden: ${msg}`,
    couldNotCreateChat: (msg: string) => `Chat konnte nicht erstellt werden: ${msg} — läuft das Backend?`,
    chatFallbackLabel: 'Chat',
    resizeMindMap: 'Mind-Map-Höhe anpassen',
    resizeChatColumn: 'Chat-Spalte anpassen',
  },
};

const ALL: Record<AppLanguage, Strings> = { en, de };

/** Re-rendert die Komponente beim Sprachwechsel mit (Hook-Variante). */
export function useStrings(): Strings {
  return ALL[useAppLanguage()];
}

/** Für Code außerhalb von React (Module, Event-Handler ohne Hook-Zugriff). */
export function getStrings(): Strings {
  return ALL[getAppLanguage()];
}
