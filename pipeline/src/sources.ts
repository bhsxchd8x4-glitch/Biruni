import type { Domain } from "@biruni/schema";

export type FixtureFormat = "json" | "csv" | "geojson";

export type FetchStrategy =
  | "single"
  | "worldbank_v2"
  | "data360_paginated"
  | "who_odata";

export interface UpstreamSource {
  readonly id: string;
  readonly indicator_id: string | null;
  readonly domain: Domain | null;
  readonly filename: string;
  readonly url: string;
  readonly format: FixtureFormat;
  readonly fetch_strategy: FetchStrategy;
  readonly publisher: string;
  readonly attribution: string;
  readonly license: string;
  readonly methodology_url: string;
  readonly required_csv_columns?: readonly string[];
}

const WB_V2_DATE_WINDOW = "2016:2026";
const WB_V2_PER_PAGE = "20000";

function wbIndicatorUrl(wbCode: string): string {
  return `https://api.worldbank.org/v2/country/all/indicator/${wbCode}?format=json&per_page=${WB_V2_PER_PAGE}&date=${WB_V2_DATE_WINDOW}`;
}

function wbMethodologyUrl(wbCode: string): string {
  return `https://data.worldbank.org/indicator/${wbCode}`;
}

function data360Url(databaseId: string, indicatorCode: string): string {
  return `https://data360api.worldbank.org/data360/data?DATABASE_ID=${encodeURIComponent(databaseId)}&INDICATOR=${encodeURIComponent(indicatorCode)}`;
}

/**
 * Approved v2 upstream data sources strictly matching `docs/data-sources.md`.
 * Contains 17 indicator payloads across 4 domains plus 3 reference/geometry fixtures (20 total).
 */
export const SOURCES: readonly UpstreamSource[] = [
  // World Bank Country Metadata
  {
    id: "wb_countries",
    indicator_id: null,
    domain: null,
    filename: "wb_countries.json",
    url: "https://api.worldbank.org/v2/country?format=json&per_page=500",
    format: "json",
    fetch_strategy: "worldbank_v2",
    publisher: "World Bank",
    attribution: "World Bank Country Metadata API v2",
    license: "CC-BY 4.0",
    methodology_url:
      "https://datahelpdesk.worldbank.org/knowledgebase/articles/898590-country-api-queries",
  },

  // World Bank Indicators API v2 (11 indicators)
  {
    id: "wdi_pm25_air_pollution",
    indicator_id: "wdi_pm25_air_pollution",
    domain: "QualityOfLife",
    filename: "wdi_pm25_air_pollution.json",
    url: wbIndicatorUrl("EN.ATM.PM25.MC.M3"),
    format: "json",
    fetch_strategy: "worldbank_v2",
    publisher: "World Bank (WDI)",
    attribution: "World Bank World Development Indicators (EN.ATM.PM25.MC.M3)",
    license: "CC-BY 4.0",
    methodology_url: wbMethodologyUrl("EN.ATM.PM25.MC.M3"),
  },
  {
    id: "wdi_under5_mortality",
    indicator_id: "wdi_under5_mortality",
    domain: "QualityOfLife",
    filename: "wdi_under5_mortality.json",
    url: wbIndicatorUrl("SH.DYN.MORT"),
    format: "json",
    fetch_strategy: "worldbank_v2",
    publisher: "UN IGME via World Bank (WDI)",
    attribution:
      "UN Inter-agency Group for Child Mortality Estimation via World Bank WDI (SH.DYN.MORT)",
    license: "CC-BY 4.0",
    methodology_url: wbMethodologyUrl("SH.DYN.MORT"),
  },
  {
    id: "wdi_basic_water",
    indicator_id: "wdi_basic_water",
    domain: "QualityOfLife",
    filename: "wdi_basic_water.json",
    url: wbIndicatorUrl("SH.H2O.BASW.ZS"),
    format: "json",
    fetch_strategy: "worldbank_v2",
    publisher: "WHO/UNICEF JMP via World Bank (WDI)",
    attribution:
      "WHO/UNICEF Joint Monitoring Programme via World Bank WDI (SH.H2O.BASW.ZS)",
    license: "CC-BY 4.0",
    methodology_url: wbMethodologyUrl("SH.H2O.BASW.ZS"),
  },
  {
    id: "wdi_internet_users",
    indicator_id: "wdi_internet_users",
    domain: "QualityOfLife",
    filename: "wdi_internet_users.json",
    url: wbIndicatorUrl("IT.NET.USER.ZS"),
    format: "json",
    fetch_strategy: "worldbank_v2",
    publisher: "ITU via World Bank (WDI)",
    attribution:
      "International Telecommunication Union (ITU) via World Bank WDI (IT.NET.USER.ZS)",
    license: "CC-BY 4.0",
    methodology_url: wbMethodologyUrl("IT.NET.USER.ZS"),
  },
  {
    id: "wdi_gdp_pcap_ppp",
    indicator_id: "wdi_gdp_pcap_ppp",
    domain: "Economy",
    filename: "wdi_gdp_pcap_ppp.json",
    url: wbIndicatorUrl("NY.GDP.PCAP.PP.CD"),
    format: "json",
    fetch_strategy: "worldbank_v2",
    publisher: "World Bank (WDI)",
    attribution: "World Bank World Development Indicators (NY.GDP.PCAP.PP.CD)",
    license: "CC-BY 4.0",
    methodology_url: wbMethodologyUrl("NY.GDP.PCAP.PP.CD"),
  },
  {
    id: "wdi_gini_index",
    indicator_id: "wdi_gini_index",
    domain: "Economy",
    filename: "wdi_gini_index.json",
    url: wbIndicatorUrl("SI.POV.GINI"),
    format: "json",
    fetch_strategy: "worldbank_v2",
    publisher: "World Bank (WDI)",
    attribution: "World Bank World Development Indicators (SI.POV.GINI)",
    license: "CC-BY 4.0",
    methodology_url: wbMethodologyUrl("SI.POV.GINI"),
  },
  {
    id: "wdi_cpi_inflation",
    indicator_id: "wdi_cpi_inflation",
    domain: "Economy",
    filename: "wdi_cpi_inflation.json",
    url: wbIndicatorUrl("FP.CPI.TOTL.ZG"),
    format: "json",
    fetch_strategy: "worldbank_v2",
    publisher: "World Bank (WDI)",
    attribution: "World Bank World Development Indicators (FP.CPI.TOTL.ZG)",
    license: "CC-BY 4.0",
    methodology_url: wbMethodologyUrl("FP.CPI.TOTL.ZG"),
  },
  {
    id: "wdi_unemployment_ilo",
    indicator_id: "wdi_unemployment_ilo",
    domain: "Economy",
    filename: "wdi_unemployment_ilo.json",
    url: wbIndicatorUrl("SL.UEM.TOTL.ZS"),
    format: "json",
    fetch_strategy: "worldbank_v2",
    publisher: "ILO via World Bank (WDI)",
    attribution:
      "International Labour Organization (ILOSTAT modeled estimate) via World Bank WDI (SL.UEM.TOTL.ZS)",
    license: "CC-BY 4.0",
    methodology_url: wbMethodologyUrl("SL.UEM.TOTL.ZS"),
  },
  {
    id: "wdi_renewable_energy_share",
    indicator_id: "wdi_renewable_energy_share",
    domain: "Ecology",
    filename: "wdi_renewable_energy_share.json",
    url: wbIndicatorUrl("EG.FEC.RNEW.ZS"),
    format: "json",
    fetch_strategy: "worldbank_v2",
    publisher: "World Bank (WDI)",
    attribution: "World Bank World Development Indicators (EG.FEC.RNEW.ZS)",
    license: "CC-BY 4.0",
    methodology_url: wbMethodologyUrl("EG.FEC.RNEW.ZS"),
  },
  {
    id: "wdi_protected_areas",
    indicator_id: "wdi_protected_areas",
    domain: "Ecology",
    filename: "wdi_protected_areas.json",
    url: wbIndicatorUrl("ER.PTD.TOTL.ZS"),
    format: "json",
    fetch_strategy: "worldbank_v2",
    publisher: "UNEP-WCMC via World Bank (WDI)",
    attribution:
      "UNEP-WCMC & IUCN World Database on Protected Areas via World Bank WDI (ER.PTD.TOTL.ZS)",
    license: "CC-BY 4.0",
    methodology_url: wbMethodologyUrl("ER.PTD.TOTL.ZS"),
  },
  {
    id: "wdi_forest_area",
    indicator_id: "wdi_forest_area",
    domain: "Ecology",
    filename: "wdi_forest_area.json",
    url: wbIndicatorUrl("AG.LND.FRST.ZS"),
    format: "json",
    fetch_strategy: "worldbank_v2",
    publisher: "FAO via World Bank (WDI)",
    attribution:
      "Food and Agriculture Organization (FAO) via World Bank WDI (AG.LND.FRST.ZS)",
    license: "CC-BY 4.0",
    methodology_url: wbMethodologyUrl("AG.LND.FRST.ZS"),
  },

  // World Bank Data360 API v1 (4 indicators: RSF + V-Dem)
  {
    id: "rsf_press_freedom",
    indicator_id: "rsf_press_freedom",
    domain: "RuleOfLawAndMedia",
    filename: "rsf_press_freedom.json",
    url: data360Url("RWB_PFI", "RWB_PFI_OVRL"),
    format: "json",
    fetch_strategy: "data360_paginated",
    publisher: "Reporters Without Borders (RSF)",
    attribution:
      "Reporters Without Borders (RSF) World Press Freedom Index via World Bank Data360",
    license: "License Specified Externally (RSF; Data360 API wrapper CC-BY 4.0)",
    methodology_url: "https://rsf.org/en/index",
  },
  {
    id: "vdem_accountability",
    indicator_id: "vdem_accountability",
    domain: "RuleOfLawAndMedia",
    filename: "vdem_accountability.json",
    url: data360Url("VDEM_CORE", "VDEM_CORE_V2X_ACCOUNTABILITY"),
    format: "json",
    fetch_strategy: "data360_paginated",
    publisher: "V-Dem Institute",
    attribution:
      "V-Dem Institute Political Accountability Index via World Bank Data360",
    license: "License Specified Externally (V-Dem; Data360 API wrapper CC-BY 4.0)",
    methodology_url: "https://www.v-dem.net/about/v-dem-project/methodology/",
  },
  {
    id: "vdem_access_to_justice",
    indicator_id: "vdem_access_to_justice",
    domain: "RuleOfLawAndMedia",
    filename: "vdem_access_to_justice.json",
    url: data360Url("VDEM_CORE", "VDEM_CORE_V2XCL_ACJST"),
    format: "json",
    fetch_strategy: "data360_paginated",
    publisher: "V-Dem Institute",
    attribution:
      "V-Dem Institute Access to Justice Index via World Bank Data360",
    license: "License Specified Externally (V-Dem; Data360 API wrapper CC-BY 4.0)",
    methodology_url: "https://www.v-dem.net/about/v-dem-project/methodology/",
  },
  {
    id: "vdem_political_corruption",
    indicator_id: "vdem_political_corruption",
    domain: "RuleOfLawAndMedia",
    filename: "vdem_political_corruption.json",
    url: data360Url("VDEM_CORE", "VDEM_CORE_V2X_CORR"),
    format: "json",
    fetch_strategy: "data360_paginated",
    publisher: "V-Dem Institute",
    attribution:
      "V-Dem Institute Political Corruption Index via World Bank Data360",
    license: "License Specified Externally (V-Dem; Data360 API wrapper CC-BY 4.0)",
    methodology_url: "https://www.v-dem.net/about/v-dem-project/methodology/",
  },

  // WHO Global Health Observatory (GHO OData API: 2 files)
  {
    id: "who_countries",
    indicator_id: null,
    domain: null,
    filename: "who_countries.json",
    url: "https://ghoapi.azureedge.net/api/DIMENSION/COUNTRY/DimensionValues",
    format: "json",
    fetch_strategy: "who_odata",
    publisher: "WHO GHO",
    attribution: "World Health Organization Global Health Observatory Country Dimension",
    license: "WHO Open Public Data (attribution required)",
    methodology_url: "https://www.who.int/data/gho/info/gho-odata-api",
  },
  {
    id: "who_life_expectancy",
    indicator_id: "who_life_expectancy",
    domain: "QualityOfLife",
    filename: "who_life_expectancy.json",
    // WHO GHO OData migrated sex dimension codes from 'BTSX' to 'SEX_BTSX'.
    url: "https://ghoapi.azureedge.net/api/WHOSIS_000001?$filter=Dim1%20eq%20%27SEX_BTSX%27",
    format: "json",
    fetch_strategy: "who_odata",
    publisher: "WHO GHO",
    attribution:
      "World Health Organization Global Health Observatory (WHOSIS_000001, Both Sexes)",
    license: "WHO Open Public Data (attribution required)",
    methodology_url:
      "https://www.who.int/data/gho/data/indicators/indicator-details/GHO/life-expectancy-at-birth-(years)",
  },

  // Our World in Data CO2 Catalog CSV (1 file)
  {
    id: "owid_co2_per_capita",
    indicator_id: "owid_co2_per_capita",
    domain: "Ecology",
    filename: "owid_co2_per_capita.csv",
    url: "https://catalog.ourworldindata.org/emissions/owid_co2/owid_co2.csv",
    format: "csv",
    fetch_strategy: "single",
    publisher: "Global Carbon Project via OWID",
    attribution:
      "Global Carbon Project via Our World in Data CO2 Emissions Catalog",
    license: "CC-BY 4.0 (Our World in Data & Global Carbon Project)",
    methodology_url: "https://ourworldindata.org/co2-and-greenhouse-gas-emissions",
    required_csv_columns: ["country", "year", "co2_per_capita"],
  },

  // Natural Earth 1:110m Admin 0 Countries GeoJSON (1 file)
  {
    id: "natural_earth_countries",
    indicator_id: null,
    domain: null,
    filename: "natural_earth_countries.geojson",
    url: "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson",
    format: "geojson",
    fetch_strategy: "single",
    publisher: "Natural Earth",
    attribution:
      "Natural Earth Admin 0 Countries 1:110m (de facto territorial control)",
    license: "Public Domain",
    methodology_url:
      "https://www.naturalearthdata.com/downloads/110m-cultural-vectors/",
  },
] as const;

export const SOURCES_BY_ID: ReadonlyMap<string, UpstreamSource> = new Map(
  SOURCES.map((source) => [source.id, source]),
);
