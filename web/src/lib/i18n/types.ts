import type { Domain } from "@biruni/schema";

export type SupportedLocale = "en" | "de" | "fr" | "es" | "ar" | "pt" | "tr";

export interface LocaleMeta {
  readonly code: SupportedLocale;
  readonly nativeLabel: string;
  readonly englishName: string;
  readonly shortCode: string;
  readonly intlLocale: string;
  readonly dir: "ltr" | "rtl";
}

export const LOCALES: readonly LocaleMeta[] = [
  {
    code: "en",
    nativeLabel: "English",
    englishName: "English",
    shortCode: "EN",
    intlLocale: "en-US",
    dir: "ltr",
  },
  {
    code: "de",
    nativeLabel: "Deutsch",
    englishName: "German",
    shortCode: "DE",
    intlLocale: "de-DE",
    dir: "ltr",
  },
  {
    code: "fr",
    nativeLabel: "Français",
    englishName: "French",
    shortCode: "FR",
    intlLocale: "fr-FR",
    dir: "ltr",
  },
  {
    code: "es",
    nativeLabel: "Español",
    englishName: "Spanish",
    shortCode: "ES",
    intlLocale: "es-ES",
    dir: "ltr",
  },
  {
    code: "ar",
    nativeLabel: "العربية",
    englishName: "Arabic",
    shortCode: "AR",
    intlLocale: "ar",
    dir: "rtl",
  },
  {
    code: "pt",
    nativeLabel: "Português",
    englishName: "Portuguese",
    shortCode: "PT",
    intlLocale: "pt-BR",
    dir: "ltr",
  },
  {
    code: "tr",
    nativeLabel: "Türkçe",
    englishName: "Turkish",
    shortCode: "TR",
    intlLocale: "tr-TR",
    dir: "ltr",
  },
] as const;

export interface Messages {
  app: {
    pageTitle: string;
    mapAria: string;
    loadingTitle: string;
    loadingText: string;
    errorTitle: string;
    footerBoundariesPrefix: string;
    footerDeFacto: string;
    footerDataPrefix: string;
    footerSourcesBtn: string;
    languageLabel: string;
  };
  topbar: {
    tagline: string;
    guideLabel: string;
    guideAria: string;
    offlineBadge: string;
    offlineTitle: string;
    scoredSuffix: string;
    insufficientSuffix: string;
    verificationAlert: string;
    tier3Prefix: string;
    tier2Prefix: string;
    tier1Prefix: string;
    snapshotPrefix: string;
    integrityAria: string;
    tooltipTier2: (count: number, snapshotId: string) => string;
    tooltipTier1Ref: (snapshotId: string) => string;
    tooltipDefault: (snapshotId: string, claims: number, indicators: number) => string;
  };
  search: {
    placeholder: string;
    ariaLabel: string;
    clearAria: string;
    listboxAria: string;
    empty: string;
    insufPill: string;
  };
  controls: {
    barAria: string;
    presetsAria: string;
    normalizationAria: string;
    aggregationAria: string;
    modifiedDotTitle: string;
    arith: string;
    geom: string;
    geomDisabledTitle: string;
    geomEnabledTitle: string;
    weights: string;
    customBadge: string;
    share: string;
    copied: string;
    shareTitle: string;
    embed: string;
    embedTitle: string;
    perfTitle: string;
    compare: string;
    compareTitle: string;
    rankings: string;
    rankingsTitle: string;
  };
  weights: {
    title: string;
    equal: string;
    equalTitle: string;
    reset: string;
    resetTitle: string;
    closeAria: string;
    allZeroWarning: string;
    higher: string;
    lower: string;
    panelAria: string;
    solo: string;
    soloActive: string;
    soloTitle: string;
  };
  legend: {
    ariaLabel: string;
    zscoreTitle: string;
    anchoredTitle: string;
    counts: (mapped: number, insufficient: number) => string;
    hatchTitle: string;
    insufficientLabel: string;
  };
  hover: {
    closeAria: string;
    coverage: string;
    freshness: string;
    indicators: string;
    insufficient: string;
    reasonCoverage: (actual: string, required: string) => string;
    reasonNoClaims: string;
    reasonAllZero: string;
    noEntry: string;
  };
  drawer: {
    ariaLabel: (name: string) => string;
    linkBtn: string;
    copiedBtn: string;
    linkTitle: string;
    closeAria: string;
    tabsAria: string;
    tabIndicators: string;
    tabPolicy: string;
    tabMedia: string;
    compositeZScore: string;
    compositeScore: string;
    coverage: string;
    freshness: string;
    indicators: string;
    formulaPrefix: string;
    formulaZScore: string;
    formulaAnchored: string;
    formulaGeometric: string;
    formulaArithmetic: string;
    traceTitle: string;
    expandAll: string;
    collapseAll: string;
    missingNotImputed: string;
    weightAbbr: string;
    polarityAndScale: string;
    referenceMeanStd: string;
    anchorRange: string;
    trendDelta: string;
    freshnessAndWeight: string;
    publisherAndLicense: string;
    methodology: string;
    primarySource: string;
    insufficientTitle: string;
    antiBiasTitle: string;
    antiBiasBodyBefore: string;
    antiBiasBodyAfter: string;
    noSnapshotEntry: (id: string) => string;
    trendImproving: string;
    trendDeclining: string;
    trendStable: string;
    trendUnknown: string;
    reliabilityHigh: string;
    reliabilityMedium: string;
    reliabilityExperimental: string;
    tier1: string;
    tier2: string;
    tier3: string;
    tier0: string;
    tierNone: string;
    scopePerCapita: string;
    scopeAggregate: string;
    scopeRatio: string;
    scopeIndex: string;
    polarityHigher: string;
    polarityLower: string;
    polarityTargetBand: (low: number, high: number) => string;
    insufficientCoverage: (actual: string, required: string) => string;
    insufficientNoClaims: string;
    insufficientAllZero: string;
    historyTitle: (startYear: number, endYear: number) => string;
    historyMinMax: (min: string, max: string, count: number) => string;
    compareAdd: string;
    compareAdded: string;
    compareFull: string;
    soloOnMap: string;
    soloActiveOnMap: string;
  };
  policy: {
    contextTitle: string;
    wikidataTitle: string;
    system: string;
    systemFallback: string;
    headOfState: string;
    headOfGovernment: string;
    memberships: string;
    sourceFoot: (date: string) => string;
    noContext: (countryName: string) => string;
    trackerTitle: (count: number) => string;
    nonScored: string;
    guardrailNote: string;
    noGoals: (countryName: string) => string;
    targetLabel: (metric: string) => string;
    measuredLabel: string;
    noMeasurement: string;
    officialSource: string;
    supportingHeading: string;
    criticalHeading: string;
    contextualHeading: string;
    statusDeclared: string;
    statusLegislated: string;
    statusInProgress: string;
    statusMetricMet: string;
    statusMetricMissed: string;
  };
  media: {
    rsfTitle: string;
    rsfIntro: string;
    noRsf: (countryName: string) => string;
    dimPolitical: string;
    dimPoliticalHint: string;
    dimEconomic: string;
    dimEconomicHint: string;
    dimLegislative: string;
    dimLegislativeHint: string;
    dimSocial: string;
    dimSocialHint: string;
    dimSafety: string;
    dimSafetyHint: string;
    transparencyTitle: (count: number) => string;
    nonScored: string;
    guardrailNote: string;
    noOutlets: (countryName: string) => string;
    verifiedOf4: (count: number) => string;
    critOwnership: string;
    critCorrections: string;
    critCharter: string;
    critSources: string;
    primaryDisclosure: string;
    modelPublicService: string;
    modelNonprofit: string;
    modelCooperative: string;
    modelCommercial: string;
    modelStateOwned: string;
    statusVerified: string;
    statusPartial: string;
    statusNotPublished: string;
    bridgingTitle: (count: number) => string;
    bridgingGuardrail: string;
    bridgingNoClaims: (countryName: string) => string;
    bridgingStatusHelpful: string;
    bridgingStatusDisputed: string;
    bridgingStatusPolarized: string;
    bridgingStatusInsufficient: string;
    bridgingModeSim: string;
    bridgingModeLive: string;
    bridgingCommonGround: string;
    bridgingPolarization: string;
    bridgingCampA: string;
    bridgingCampB: string;
    bridgingNullifiers: (count: number) => string;
    bridgingArticleLink: string;
    bridgingEvidenceLink: string;
    bridgingPreviewBtn: string;
    bridgingPreviewHide: string;
    bridgingPreviewTitle: string;
    bridgingPreviewIntro: string;
    bridgingPreviewPlaceholder: string;
    bridgingPreviewVoteHelpful: string;
    bridgingPreviewVoteDisputed: string;
    bridgingPreviewDerived: string;
    bridgingPreviewSponsorNote: string;
  };
  guide: {
    closeAria: string;
    title: string;
    subtitle: string;
    step1Title: string;
    step1BodyPrefix: string;
    step1Weights: string;
    step1BodySuffix: string;
    step2Title: string;
    step2BodyPrefix: string;
    step2BodyMid: string;
    step2Drawer: string;
    step2BodySuffix: string;
    step3Title: string;
    step3BodyPrefix: string;
    step3Share: string;
    step3BodySuffix: string;
    modesTitle: string;
    modeScaleTerm: string;
    modeScaleAnchored: string;
    modeScaleAnchoredDesc: string;
    modeScaleZScore: string;
    modeScaleZScoreAbove: string;
    modeScaleZScoreBelow: string;
    modeScaleZScoreEnd: string;
    modeAggTerm: string;
    modeAggArith: string;
    modeAggArithDesc: string;
    modeAggGeom: string;
    modeAggGeomDesc: string;
    modeHatchTerm: string;
    modeHatchBefore: string;
    modeHatchNever: string;
    modeHatchMid: string;
    modeHatchAfter: string;
    trustTitle: string;
    trustBodyBefore: string;
    trustBodyMid: string;
    trustBodyAfter: string;
    methodologyDesc: string;
    methodologyLink: string;
  };
  attribution: {
    closeAria: string;
    title: string;
    snapshotLabel: string;
    schemaLabel: string;
    tabsAria: string;
    tabVerification: string;
    tabAttesters: string;
    tabSources: string;
    tier1StateVerified: string;
    tier1StateMismatch: string;
    tier1StateUnavailable: string;
    tier1Desc: string;
    tier2Invalid: (n: number) => string;
    tier2Signed: (n: number) => string;
    tier2SelfCheckOk: string;
    tier2ReadyZero: string;
    tier2DescPrefix: string;
    tier2DescSuffix: string;
    tier2RefNote: string;
    tier3State: string;
    tier3SimOk: (n: number) => string;
    tier3LiveOnchain: (n: number) => string;
    tier3Invalid: (n: number) => string;
    tier3Desc: string;
    zkChecksTitle: (count: number) => string;
    zkStatusOnchain: string;
    zkStatusSim: string;
    zkStatusMismatch: string;
    zkStatusDupNullifier: string;
    zkSponsorTitle: string;
    zkSponsorDetails: (maxPerEpoch: number, mode: string) => string;
    zkThresholdPassed: string;
    zkThresholdFailed: string;
    liveChecksTitle: (count: number) => string;
    noAttestations: string;
    integrityTitle: string;
    matchWord: string;
    mismatchWord: string;
    unverifiedWord: string;
    pipelineCommit: string;
    registryTitle: (count: number) => string;
    registryIntroBefore: string;
    registryIntroAfter: string;
    noAttesters: string;
    statsAttestations: string;
    statsClean: string;
    statsCorrections: string;
    statsOpenChallenges: string;
    ledgerTitle: (count: number) => string;
    ledgerIntro: string;
    noCorrections: string;
    attesterLabel: string;
    reportedLabel: string;
    resolvedLabel: string;
    primaryEvidence: string;
    neutralityTitle: string;
    neutralityBodyBefore: string;
    neutralityBodyMid: string;
    neutralityBodyAfter: string;
    publishersTitle: (count: number) => string;
    fetchedLabel: string;
    licensingTitle: string;
    licensingCoreLabel: string;
    licensingCoreDesc: string;
    licensingWebLabel: string;
    licensingWebDesc: string;
    statusVerifiedTier2: string;
    statusVerifiedRef: string;
    statusRevoked: string;
    statusRotated: string;
    statusInvalidSig: string;
    statusUnknownAttester: string;
    statusAlgoMismatch: string;
    statusFpMismatch: string;
    statusManifestMismatch: string;
    statusCryptoUnavailable: string;
    outcomeUpheld: string;
    outcomeOpen: string;
    outcomeDismissed: string;
    outcomeRetracted: string;
  };
  compare: {
    dialogAria: string;
    title: string;
    subtitle: string;
    closeAria: string;
    shareBtn: string;
    copiedBtn: string;
    clearAll: string;
    addPlaceholder: string;
    addSlotHint: (max: number) => string;
    removeAria: (name: string) => string;
    emptyTitle: string;
    emptyBody: string;
    quickAddLabel: string;
    sectionOverview: string;
    sectionDomains: string;
    sectionIndicators: string;
    sectionMedia: string;
    rowScore: string;
    rowTrend: string;
    rowCoverage: string;
    rowFreshness: string;
    rowRsfPolitical: string;
    rowRsfSafety: string;
    rowPolicyGoals: string;
    rowMediaOutlets: string;
    focusCountryBtn: string;
    insufficientShort: string;
  };
  rankings: {
    dialogAria: string;
    title: string;
    subtitle: (shown: number, total: number) => string;
    closeAria: string;
    searchPlaceholder: string;
    regionAll: string;
    onlyScoredLabel: string;
    sortLabel: string;
    sortScore: string;
    sortTrend: string;
    sortCoverage: string;
    sortName: string;
    exportCsv: string;
    exportJson: string;
    colRank: string;
    colCountry: string;
    colRegion: string;
    colScore: string;
    colTrend: string;
    colCoverage: string;
    colCompare: string;
    emptyResult: string;
    reproFoot: (snapshotId: string, shortHash: string) => string;
  };
  embed: {
    dialogAria: string;
    title: string;
    subtitle: string;
    closeAria: string;
    heightLabel: string;
    includeFocusLabel: (countryName: string) => string;
    snippetLabel: string;
    copyCode: string;
    copiedCode: string;
    copyUrl: string;
    copiedUrl: string;
    openPreview: string;
    note: string;
    iframeTitle: string;
    openInBiruni: string;
    badgeAria: string;
    attributionShort: string;
  };
  timeMachine: {
    barAria: string;
    playAria: string;
    pauseAria: string;
    sliderAria: string;
    latestLabel: string;
    latestTitle: string;
    historicalBadge: (year: number) => string;
    windowHint: (year: number) => string;
  };
  delta: {
    toggleLabel: string;
    toggleTitle: string;
    legendTitle: (fromYear: number, toYear: number) => string;
    barAria: string;
    fromYearAria: string;
    toYearAria: string;
    exitLabel: string;
    exitTitle: string;
    tabRankings: string;
    tabMovers: string;
    topRisers: string;
    topDecliners: string;
    showOnMapBtn: string;
    colFromScore: (year: number) => string;
    colToScore: (year: number) => string;
    colDelta: string;
    moversSubtitle: (shown: number, fromYear: number, toYear: number) => string;
    hoverFromTo: (fromYear: number, toYear: number) => string;
    noMovers: string;
  };
  a11y: {
    paletteCbLabel: string;
    paletteCbTitle: string;
    paletteCbSeqBadge: string;
    paletteCbDivBadge: string;
    reducedMotionHint: string;
    pwaUpdateText: string;
    pwaReloadBtn: string;
    pwaDismissAria: string;
  };
  domains: Record<Domain, string>;
  presets: Record<string, string>;
  indicators: Record<string, string>;
  units: Record<string, string>;
  regions: Record<string, string>;
  governmentForms: Record<string, string>;
}
