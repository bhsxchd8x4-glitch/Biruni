# Open Data Sources & TypeScript ETL Specification (v1 MVP)

## 1. Selection Criteria
All v1 sources must satisfy four rules:
1. **Machine-readable & key-free** (REST JSON, OData, or direct CSV catalog—no HTML scraping).
2. **Open license** allowing redistribution with attribution.
3. **Institutional diversity** (World Bank, WHO, RSF, V-Dem, Global Carbon Project / OWID).
4. **Verifiable provenance** (immutable download URL + raw payload SHA-256 computed via `node:crypto` and stored in `data/manifest.json`).

## 2. Core Indicator Matrix (17 Indicators across 4 Domains — v2)

| Indicator ID | Domain | Label | Publisher | Upstream API / ID | Polarity | Transform | Unit Scope | Reliability |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `who_life_expectancy` | `QualityOfLife` | Life Expectancy at Birth (years) | WHO GHO | `WHOSIS_000001` (`Dim1 eq 'SEX_BTSX'`) | `HigherIsBetter` | `Linear` | `PerCapita` | `High` |
| `wdi_pm25_air_pollution` | `QualityOfLife` | PM2.5 Air Pollution (µg/m³) | World Bank (WDI) | `EN.ATM.PM25.MC.M3` | `LowerIsBetter` | `Log10` | `Ratio` | `Medium` |
| `wdi_under5_mortality` | `QualityOfLife` | Under-5 Mortality Rate (per 1,000 live births) | UN IGME via World Bank (WDI) | `SH.DYN.MORT` | `LowerIsBetter` | `Log10` | `Ratio` | `High` |
| `wdi_basic_water` | `QualityOfLife` | Basic Drinking Water Access (% pop.) | WHO/UNICEF JMP via World Bank (WDI) | `SH.H2O.BASW.ZS` | `HigherIsBetter` | `Linear` | `Ratio` | `High` |
| `wdi_internet_users` | `QualityOfLife` | Internet Users (% pop.) | ITU via World Bank (WDI) | `IT.NET.USER.ZS` | `HigherIsBetter` | `Linear` | `Ratio` | `High` |
| `wdi_gdp_pcap_ppp` | `Economy` | GDP per Capita, PPP (Intl. $) | World Bank (WDI) | `NY.GDP.PCAP.PP.CD` | `HigherIsBetter` | `Log10` | `PerCapita` | `High` |
| `wdi_gini_index` | `Economy` | Income Inequality (Gini Index) | World Bank (WDI) | `SI.POV.GINI` | `LowerIsBetter` | `Linear` | `Index` | `Medium` |
| `wdi_cpi_inflation` | `Economy` | Consumer Price Inflation (% p.a.) | World Bank (WDI) | `FP.CPI.TOTL.ZG` | `TargetBand(1.0, 3.0)` | `Linear` | `Ratio` | `High` |
| `wdi_unemployment_ilo` | `Economy` | Unemployment Rate (% labor force, ILO) | ILO via World Bank (WDI) | `SL.UEM.TOTL.ZS` | `LowerIsBetter` | `Linear` | `Ratio` | `High` |
| `owid_co2_per_capita` | `Ecology` | CO₂ Emissions per Capita (t/yr) | Global Carbon Project via OWID | `owid_co2.csv` (`co2_per_capita`) | `LowerIsBetter` | `Log10` | `PerCapita` | `High` |
| `wdi_renewable_energy_share` | `Ecology` | Renewable Energy Share (% final) | World Bank (WDI) | `EG.FEC.RNEW.ZS` | `HigherIsBetter` | `Linear` | `Ratio` | `High` |
| `wdi_protected_areas` | `Ecology` | Terrestrial & Marine Protected Areas (% total) | UNEP-WCMC via World Bank (WDI) | `ER.PTD.TOTL.ZS` | `HigherIsBetter` | `Linear` | `Ratio` | `Medium` |
| `wdi_forest_area` | `Ecology` | Forest Area (% of land area) | FAO via World Bank (WDI) | `AG.LND.FRST.ZS` | `HigherIsBetter` | `Linear` | `Ratio` | `High` |
| `rsf_press_freedom` | `RuleOfLawAndMedia` | World Press Freedom Index (0–100) | Reporters Without Borders (RSF) | Data360 `RWB_PFI` → `RWB_PFI_OVRL` | `HigherIsBetter` | `Linear` | `Index` | `Medium` |
| `vdem_accountability` | `RuleOfLawAndMedia` | Political Accountability Index | V-Dem Institute | Data360 `VDEM_CORE` → `VDEM_CORE_V2X_ACCOUNTABILITY` | `HigherIsBetter` | `Linear` | `Index` | `Medium` |
| `vdem_access_to_justice` | `RuleOfLawAndMedia` | Access to Justice & Rule of Law | V-Dem Institute | Data360 `VDEM_CORE` → `VDEM_CORE_V2XCL_ACJST` | `HigherIsBetter` | `Linear` | `Index` | `Medium` |
| `vdem_political_corruption` | `RuleOfLawAndMedia` | Political Corruption Index (V-Dem) | V-Dem Institute | Data360 `VDEM_CORE` → `VDEM_CORE_V2X_CORR` | `LowerIsBetter` | `Linear` | `Index` | `Medium` |

*Optional v1.1 Media Depth:* RSF exposes five contextual sub-indices in Data360 (`RWB_PFI_PLC`, `RWB_PFI_ECC`, `RWB_PFI_LGC`, `RWB_PFI_SLC`, `RWB_PFI_SFTY`) that can be attached as supplementary detail fields in the country drawer.

## 3. Endpoint & License Reference

### A. World Bank Indicators API v2
- **URL Template:** `https://api.worldbank.org/v2/country/all/indicator/{INDICATOR_ID}?format=json&per_page=20000&date=2016:2026`
- **Countries Metadata:** `https://api.worldbank.org/v2/country?format=json&per_page=500` (filter out aggregates where `region.id == "NA"`).
- **License:** CC-BY 4.0 (no API key required).

### B. World Bank Data360 API v1 (RSF & V-Dem)
- **Base URL:** `https://data360api.worldbank.org`
- **Data Endpoint:** `GET /data360/data` (query by `DATABASE_ID` and `INDICATOR`), metadata via `POST /data360/metadata`.
- **License:** API wrapper under CC-BY 4.0; RSF and V-Dem datasets carry `License Specified Externally`—always display original publisher attribution and methodology links (`rsf.org`, `v-dem.net`).
- **Fallback:** Direct CSV exports from `v-dem.net` and `rsf.org` if Data360 schema changes.

### C. WHO Global Health Observatory (GHO OData API)
- **URL:** `https://ghoapi.azureedge.net/api/WHOSIS_000001?$filter=Dim1 eq 'SEX_BTSX'`
- **Country Dimension:** `https://ghoapi.azureedge.net/api/DIMENSION/COUNTRY/DimensionValues`
- **Key Field:** `SpatialDim` uses ISO-3166-1 Alpha-3 codes; `TimeDim` gives observation year.
- **License:** Open WHO public data with attribution (no API key required).

### D. Our World in Data (CO₂ Catalog)
- **Catalog CSV:** `https://catalog.ourworldindata.org/emissions/owid_co2/owid_co2.csv`
- **Metadata / Sources:** `owid_co2.codebook.csv` and `owid_co2.sources.csv` in the same catalog path.
- **Note:** Do not use legacy `github.com/owid/co2-data` paths; pull directly from `catalog.ourworldindata.org`. Parse in TypeScript using `csv-parse`.
- **License:** CC-BY (credit both Our World in Data and Global Carbon Project).

### E. Map Geometry (Natural Earth)
- **Dataset:** Natural Earth Admin 0 – Countries (`1:110m` for fast initial load; optional `1:50m` zoom layer) saved as cleaned GeoJSON (`data/countries.geojson`).
- **TypeScript Acquisition:** Fetch directly from `nvkelso/natural-earth-vector` GeoJSON (`ne_110m_admin_0_countries.geojson`) or convert the Natural Earth shapefile via the npm `shapefile` package—no Python/GeoPandas required.
- **License:** Public Domain.
- **Neutrality Note:** Natural Earth depicts *de facto* territorial control rather than political endorsements; disclose this explicitly in the map footer.

## 4. Fixture-First Offline ETL Workflow (Quota & Speed Safeguard)
To prevent autonomous agents from wasting retries on slow or rate-limited live APIs:
1. **`fetch:fixtures`**: Executes live HTTP `fetch` once per upstream source, saves raw responses into `pipeline/fixtures/` (gitignored for bulk payloads), and writes `pipeline/fixtures/fixtures-meta.json` (source URL, UTC timestamp, SHA-256).
2. **`build:offline`**: Reads exclusively from `pipeline/fixtures/` to transform, normalize, validate via Zod, and emit `data/world_data.json`, `data/countries.geojson`, and `data/manifest.json`.
3. **`test:offline`**: Runs all ETL unit/integration tests against small, committed mock fixtures in `pipeline/test/fixtures/` with zero network access.

## 5. Critical ETL Traps (Enforced in `pipeline/` + `@biruni/schema`)
1. **Natural Earth `-99` Bug:** `ISO_A3` is `-99` for France, Norway, and several disputed territories. Resolve keys via `ISO_A3_EH` first (`FRA`, `NOR`) and maintain an explicit whitelist mapping for `XKX` (Kosovo) and `TWN` (Taiwan). Never key on `-99`.
2. **ISO-3166-1 Alpha-3 Canonicalization:** Validate every entity key against an authoritative ISO-3 table + explicit special codes; drop aggregate regions (`WLD`, `EUU`, `OED`, etc.).
3. **Rolling 6-Year Window + 10-Year History:** Pick the latest non-null observation within `[reference_year - 6, reference_year]` as `Claim.value` and store up to 10 years of prior points in `Claim.history` (sorted ascending by `year`) for 3-year and 5-year trend calculations.
4. **Zero Imputation:** Never insert `0` or mean values for missing observations; omit the `Claim` object entirely.
5. **Reproducible Anchors & Manifests:** Compute `anchor_min` (2nd percentile), `anchor_max` (98th percentile), `reference_mean`, and `reference_stddev` deterministically from the documented reference window, verify via Zod (`anchor_max > anchor_min`, `reference_stddev > 0`), and write SHA-256 hashes of all raw responses and generated artifacts to `data/manifest.json`.
