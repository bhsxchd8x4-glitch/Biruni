# Biruni — Methodology & Transparency Dossier

**Document Version:** 1.1 (v2 Indicator Expansion: 17 Primary Indicators)  
**Applies to:** Biruni Deterministic Core (`core/`, MoonBit 1.0 RC1), Canonical Snapshots (`data/world_data.json`, schema `1.0.0`), and Interactive Atlas (`web/`).  
**Repository & Live Verification:** <https://github.com/bhsxchd8x4-glitch/Biruni>

---

## 1. Mission & Glass-Box Design Principle

Named after the polymath **Al-Biruni (973–1048)**—who empirically measured Earth's radius and pioneered unbiased comparative study by letting primary sources speak for themselves—**Biruni** rejects opaque "black-box" country rankings.

Every score produced by Biruni is a **Glass Box**:
1. **Zero hidden math in the UI:** All normalization, aggregation, trend, historical Time-Machine, and year-over-year delta calculations run exclusively inside a single deterministic **MoonBit** engine (`core/src/scoring.mbt`, `core/src/bridge.mbt`), compiled to ESM/Wasm (`web/vendor/biruni-core/`). Static CI guardrails (`.agents/checks/arch_guard.mjs`) prohibit scoring math in TypeScript/Svelte.
2. **User-owned perspectives:** Default presets (`Balanced`, `Economy`, `Ecology`, `Freedom & Media`) are transparent starting weights (`Balanced` weights all 4 domains equally at 25 % each). Users can inspect any single indicator in **Solo Mode**, adjust all 17 indicator weights, switch between `0–100` Anchored Percent and `Z-Score`, switch between `Arithmetic` and non-compensatory `Geometric` aggregation, and share the exact perspective via URL parameters.
3. **Strict separation of scored metrics and qualitative context:** Political context and government policy milestones (`data/policy_context.json`) and media transparency disclosures (`data/media_context.json`) are architecturally isolated sidecars that never enter `core/`; Phase 3 bridging consensus claims (`data/bridging_claims.json`) additionally enforce `non_scored_guardrail: true` directly in `packages/schema/src/bridging.ts`. None of these qualitative sidecars ever alter numeric country scores.

---

## 2. Core Indicator Matrix, Anchor Bounds & Primary Licenses

Biruni v2 evaluates **17 open primary-source indicators across 4 domains** (`5` Quality of Life, `4` Economy, `4` Ecology, `4` Rule of Law & Media). Each snapshot freezes deterministic cross-country Winsorizing anchors (`anchor_min`, `anchor_max`) and reference statistics (`reference_mean`, `reference_stddev`) computed offline from primary API fixtures (`pipeline/fixtures/`).

| Domain | Indicator ID | Unit (`unit_scope`) | Polarity | Scale | Reliability | Anchors (`min` .. `max`) | Reference (`mean` / `stddev`) | Primary Publisher & License |
| :--- | :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| **Quality of Life** | `who_life_expectancy` | years (`PerCapita`) | Higher is better | Linear | High | `59.984` .. `83.600` | `73.153` / `6.911` | [WHO GHO](https://www.who.int/data/gho/data/indicators/indicator-details/GHO/life-expectancy-at-birth-(years)) — WHO Open Public Data (attribution required) |
| **Quality of Life** | `wdi_pm25_air_pollution` | µg/m³ (`Ratio`) | Lower is better | Log10 | Medium | `3.860` .. `65.240` | `21.672` / `15.726` | [World Bank WDI](https://data.worldbank.org/indicator/EN.ATM.PM25.MC.M3) — CC-BY 4.0 |
| **Quality of Life** | `wdi_under5_mortality` | per 1,000 live births (`Ratio`) | Lower is better | Log10 | High | `2.300` .. `96.760` | `24.208` / `24.802` | [UN IGME via World Bank WDI](https://data.worldbank.org/indicator/SH.DYN.MORT) — CC-BY 4.0 |
| **Quality of Life** | `wdi_basic_water` | % population (`Ratio`) | Higher is better | Linear | High | `52.274` .. `100.000` | `90.804` / `13.708` | [WHO/UNICEF JMP via World Bank WDI](https://data.worldbank.org/indicator/SH.H2O.BASW.ZS) — CC-BY 4.0 |
| **Quality of Life** | `wdi_internet_users` | % population (`Ratio`) | Higher is better | Linear | High | `15.401` .. `99.838` | `73.186` / `24.681` | [ITU via World Bank WDI](https://data.worldbank.org/indicator/IT.NET.USER.ZS) — CC-BY 4.0 |
| **Economy** | `wdi_gdp_pcap_ppp` | Intl. $ (`PerCapita`) | Higher is better | Log10 | High | `1,891.24` .. `129,208.84` | `33,411.35` / `32,568.11` | [World Bank WDI](https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.CD) — CC-BY 4.0 |
| **Economy** | `wdi_gini_index` | Index 0–100 (`Index`) | Lower is better | Linear | Medium | `24.700` .. `51.332` | `35.259` / `6.605` | [World Bank WDI](https://data.worldbank.org/indicator/SI.POV.GINI) — CC-BY 4.0 |
| **Economy** | `wdi_cpi_inflation` | % p.a. (`Ratio`) | Target Band `[1, 3]` | Linear | High | `-2.445` .. `62.864` | `7.462` / `22.088` | [World Bank WDI](https://data.worldbank.org/indicator/FP.CPI.TOTL.ZG) — CC-BY 4.0 |
| **Economy** | `wdi_unemployment_ilo` | % labor force (`Ratio`) | Lower is better | Linear | High | `0.883` .. `24.436` | `6.900` / `5.601` | [ILO via World Bank WDI](https://data.worldbank.org/indicator/SL.UEM.TOTL.ZS) — CC-BY 4.0 |
| **Ecology** | `owid_co2_per_capita` | t/yr (`PerCapita`) | Lower is better | Log10 | High | `0.089` .. `20.638` | `4.465` / `5.087` | [Global Carbon Project via OWID](https://ourworldindata.org/co2-and-greenhouse-gas-emissions) — CC-BY 4.0 |
| **Ecology** | `wdi_renewable_energy_share` | % final (`Ratio`) | Higher is better | Linear | High | `0.000` .. `90.900` | `29.057` / `27.193` | [World Bank WDI](https://data.worldbank.org/indicator/EG.FEC.RNEW.ZS) — CC-BY 4.0 |
| **Ecology** | `wdi_protected_areas` | % total area (`Ratio`) | Higher is better | Linear | Medium | `0.000` .. `78.732` | `15.418` / `17.049` | [UNEP-WCMC via World Bank WDI](https://data.worldbank.org/indicator/ER.PTD.TOTL.ZS) — CC-BY 4.0 |
| **Ecology** | `wdi_forest_area` | % land area (`Ratio`) | Higher is better | Linear | High | `0.004` .. `89.122` | `32.517` / `24.361` | [FAO via World Bank WDI](https://data.worldbank.org/indicator/AG.LND.FRST.ZS) — CC-BY 4.0 |
| **Rule of Law & Media** | `rsf_press_freedom` | Score 0–100 (`Index`) | Higher is better | Linear | Medium | `21.006` .. `87.093` | `55.826` / `18.260` | [RSF via Data360](https://rsf.org/en/index) — License Specified Externally (RSF; Data360 API wrapper CC-BY 4.0) |
| **Rule of Law & Media** | `vdem_access_to_justice` | Index 0–1 (`Index`) | Higher is better | Linear | Medium | `0.073` .. `0.990` | `0.625` / `0.280` | [V-Dem via Data360](https://www.v-dem.net/about/v-dem-project/methodology/) — License Specified Externally (V-Dem; Data360 API wrapper CC-BY 4.0) |
| **Rule of Law & Media** | `vdem_accountability` | Index (`Index`) | Higher is better | Linear | Medium | `-1.379` .. `1.817` | `0.528` / `0.898` | [V-Dem via Data360](https://www.v-dem.net/about/v-dem-project/methodology/) — License Specified Externally (V-Dem; Data360 API wrapper CC-BY 4.0) |
| **Rule of Law & Media** | `vdem_political_corruption` | Index 0–1 (`Index`) | Lower is better | Linear | Medium | `0.014` .. `0.931` | `0.480` / `0.301` | [V-Dem via Data360](https://www.v-dem.net/about/v-dem-project/methodology/) — License Specified Externally (V-Dem; Data360 API wrapper CC-BY 4.0) |

*Anchor figures above reflect the live canonical snapshot (`data/world_data.json`, 218 entities, 3,192 claims). Cartographic polygons use Natural Earth `1:110m` Admin 0 Countries (Public Domain, de facto boundaries) with explicit ISO-3 reconciliation (`FRA`, `NOR`, `XKX`, `TWN`). Political context uses Wikidata (`CC0`).*

---

## 3. Mathematical Specification

All equations below mirror `core/src/scoring.mbt` and `core/src/bridge.mbt` directly.

### 3.1 Normalization Modes

Let $x$ be a finite observed raw value and let $f(x) = x$ for `Linear` or $f(x) = \log_{10}(x)$ for `Log10` (with structural invariant `anchor_min > 0` for `Log10`).

#### A. Anchored Percent (`AnchoredPercent`, default `0–100`)
First, Winsorize $x$ into the documented anchor interval $[a_{\min}, a_{\max}]$:

$$x_c = \operatorname{clamp}(x, a_{\min}, a_{\max})$$

- **HigherIsBetter:**
  $$S = 100 \cdot \operatorname{clamp}\!\left(\frac{f(x_c) - f(a_{\min})}{f(a_{\max}) - f(a_{\min})},\, 0,\, 1\right)$$
- **LowerIsBetter:**
  $$S = 100 \cdot \left(1 - \operatorname{clamp}\!\left(\frac{f(x_c) - f(a_{\min})}{f(a_{\max}) - f(a_{\min})},\, 0,\, 1\right)\right)$$
- **TargetBand($\ell, h$)** (used for CPI inflation $[1\%, 3\%]$):
  $$S = \begin{cases}
    100 & \text{if } \ell \le x \le h \\
    100 \cdot \operatorname{clamp}\!\left(\frac{f(x_c) - f(a_{\min})}{f(\ell) - f(a_{\min})},\, 0,\, 1\right) & \text{if } x < \ell \\
    100 \cdot \operatorname{clamp}\!\left(\frac{f(a_{\max}) - f(x_c)}{f(a_{\max}) - f(h)},\, 0,\, 1\right) & \text{if } x > h
  \end{cases}$$

#### B. Standardized Z-Score (`ZScore`, analytical mode)
Using the snapshot's reference mean $\mu$ and positive standard deviation $\sigma > 0$:
- **HigherIsBetter:** $Z = (x - \mu) / \sigma$
- **LowerIsBetter:** $Z = -(x - \mu) / \sigma$
- **TargetBand($\ell, h$):** $Z = 0$ inside $[\ell, h]$; $-(\ell - x)/\sigma$ below $\ell$; $-(x - h)/\sigma$ above $h$.

### 3.2 Aggregation Modes

For an entity's eligible claims with positive active weights $w_i > 0$ and normalized scores $s_i$, let $W = \sum_i w_i$:

- **Arithmetic Weighted Mean (default):**
  $$S_{\text{arith}} = \frac{\sum_i w_i s_i}{W}$$
- **Non-Compensatory Damped Geometric Mean (`Geometric`, `AnchoredPercent` only):**
  $$S_{\text{geom}} = \exp\!\left(\frac{\sum_i w_i \ln(\max(s_i, 1.0))}{W}\right)$$
  The floor of `1.0` prevents a single zero indicator from collapsing the entire composite to `0` while still penalizing severe weakness in any single dimension. Combining `ZScore` with `Geometric` is structurally rejected by `validate_weight_profile` (`INVALID_MODE_COMBINATION`).

### 3.3 Freshness Decay, Trends, Historical Time-Machine & Score Deltas

- **Freshness factor** (`compute_freshness_factor`, bounded to $[0.2, 1.0]$) for observation age $\Delta t = y_{\text{ref}} - y_{\text{obs}}$:
  $$F(\Delta t) = \begin{cases}
    1.0 & \Delta t \le 2 \\
    1.0 - 0.2(\Delta t - 2) & 2 < \Delta t < 6 \\
    0.2 & \Delta t \ge 6
  \end{cases}$$
- **3-Year / 5-Year Trends:** For each claim, `find_trend_baseline` selects the exact historical point at $y_{\text{obs}} - h$ ($h \in \{3, 5\}$) or the closest observation strictly prior to $y_{\text{obs}}$ within $\pm 1$ year. Using the `AnchoredPercent` score change $\Delta s$ (preferring 3y, fallback 5y), `classify_trend_delta` labels `Improving` ($\Delta s > +1.0$), `Declining` ($\Delta s < -1.0$), `Stable` ($|\Delta s| \le 1.0$), or `Unknown`.
- **Historical Time-Machine (`2016–2025`):** `project_snapshot_as_of(snapshot, as_of_year)` / `project_claim_as_of` selects the latest finite claim observation within the 6-year rolling window $[y_{\text{as\_of}} - 5,\, y_{\text{as\_of}}]$ while retaining strictly past-only history points ($y_{\text{pt}} \le y_{\text{as\_of}}$) for trend baselines (zero future leakage).
- **Deterministic Score Deltas (`compute_map_deltas`):** For two years $y_{\text{from}} < y_{\text{to}}$, the MoonBit core reuses lazily cached per-year claim indexes (`get_or_build_year_index` + `score_indexed_entities_for_map`) to compute $\Delta = S(y_{\text{to}}) - S(y_{\text{from}})$ and per-domain deltas deterministically. If **either** year fails coverage requirements, the entity returns `ScoreDeltaOutcome::InsufficientData` (never imputed).

---

## 4. Anti-Bias & Missing-Data Rules

1. **No Silent Imputation (`InsufficientData`):** A missing indicator is never replaced by `0`, median values, or regional/global averages. Its weight is excluded from the denominator, and if covered weight ratio $W_{\text{covered}} / W_{\text{active}} < \text{min\_coverage\_ratio}$ (default `0.60`), the core returns `ScoreOutcome::InsufficientData(entity_id, CoverageBelowThreshold(actual, required))`. On the map, insufficient-data countries render in neutral slate with diagonal hatching so they cannot be confused with low-scoring countries.
2. **Balanced Qualitative Evidence:** Community and curated policy milestones (`pipeline/data/policy_goals.json`, currently 59 goals across 55 countries) are enforced by CI (`validate:community`) to include **at least one `supporting` and at least one `critical`** primary-source HTTPS citation alongside measured values.
3. **Anti-Brigading Media Consensus:** Phase 3 bridging claims (`data/bridging_claims.json`, 60 claims across 55 countries) use deterministic matrix factorization (`biruni-bridging-mf-v1`, stronger intercept regularization $\lambda_i = 0.15$ than viewpoint factor regularization $\lambda_f = 0.03$) so coordinated one-sided partisan voting classifies as `polarized_no_consensus` rather than consensus.
4. **De Facto Cartographic Neutrality:** Natural Earth `1:110m` boundaries reflect *de facto* control without expressing geopolitical endorsement. Small states omitted at `1:110m` scale (47 entities including Singapore `SGP`, Malta `MLT`, Bahrain `BHR`) remain fully scored and inspectable via search, rankings, comparison, and CLI.

---

## 5. Formal Verification (`OBL-01` through `OBL-06`)

Biruni enforces six mathematical and governance invariants across two layers: deterministic runtime tests (`47/47` tests on both `--target wasm` and `--target js`) and formal SMT proofs discharged by **`moon prove` + Z3** in Linux CI (`.github/workflows/ci.yml`, `core/src/proofs/invariants.mbt` & `core/src/proofs/obligations_spec.mbtp`):

| Obligation | Guarantee | Formal / Test Binding |
| :--- | :--- | :--- |
| **OBL-01** | **Strict Score Bounds & Finite Arithmetic:** In `AnchoredPercent` mode, every normalized, domain, and overall score is finite and lies in $[0.0, 100.0]$. | `clamp_score_bps`, `weighted_pair_mean_bps`, `core/src/obligations_property_test.mbt` |
| **OBL-02** | **Bit-Identical Determinism:** Identical logical snapshots and weight profiles produce bit-identical outputs regardless of JSON array/key ordering. | Canonical sorting in `validate.mbt` & `scoring.mbt`, `canonical_min`/`canonical_max`, permutation tests |
| **OBL-03** | **No Silent Imputation & Anti-Future-Leakage:** Missing claims are excluded (never zero-filled); below `min_coverage_ratio` returns `InsufficientData`; historical projections obey $y_{\text{obs}} \le y_{\text{as\_of}}$ and $y_{\text{as\_of}} - y_{\text{obs}} \le 5$. | `check_coverage_bps`, `is_in_historical_window`, Time-Machine & Delta bridge tests |
| **OBL-04** | **Positive Weight Scale Invariance:** Multiplying all active weights by any $k > 0$ leaves `overall_score`, `domain_scores`, and coverage decisions invariant. | `scaled_coverage_invariant`, `scaled_weighted_pair_mean_invariant`, `Double` property tests |
| **OBL-05** | **Polarity Monotonicity:** Increasing a `HigherIsBetter` raw value never decreases the score; increasing a `LowerIsBetter` raw value never increases it. | `linear_higher_is_better_bps`, `linear_lower_is_better_bps`, `polarity_monotonicity_holds` |
| **OBL-06** | **Provenance & Sanity Gate:** Rejects `TrustTier::Raw`, empty proofs, `anchor_max <= anchor_min`, `reference_stddev <= 0`, and `Log10` with `anchor_min <= 0`. | `is_claim_tier_eligible`, `are_anchors_valid`, `validate_snapshot` & Zod v4 strict schemas |

---

## 6. Cryptographic Integrity & Independent Offline Verification

Every Biruni snapshot is independently auditable without trusting any hosted frontend:

- **Trust Tier 1 (`AnchoredSnapshot`):** `data/manifest.json` pins lowercase SHA-256 digests for `data/world_data.json` (including `byte_size`), `data/countries.geojson`, and all 20 upstream source entries (Natural Earth geometry, country catalogs, and 17 indicator API responses).
- **Trust Tier 2 (`SignedMultiSource`):** Offline-verifiable Ed25519 and ECDSA P-256 (IEEE P1363) signatures over the canonical `biruni-attestation-v1` message (`data/attesters.json`, `data/attestations.json`). Reference test keys never elevate production trust tier.
- **Trust Tier 3 (`ZkAttested` / Midnight):** Selective-disclosure compliance and anonymous bridging-vote Compact contracts (`contracts/src/compact/`, Ledger 9 / `Compact 0.37.0`) with strict separation between `reference_simulation` and live `onchain_indexer` attestations.

Journalists, researchers, and automated pipelines can verify any snapshot and inspect full Glass-Box traces locally via `@biruni/cli`:

```bash
# Verify Tier 1 SHA-256, Tier 2 signatures, and Tier 3 ZK bundle offline
pnpm --filter @biruni/cli biruni verify --json

# Inspect full deterministic MoonBit calculation trace for a country and year
pnpm --filter @biruni/cli biruni inspect DEU --year 2024 --preset balanced

# Generate a local selective-disclosure threshold proof without disclosing raw inputs
pnpm --filter @biruni/cli biruni prove-threshold --entity DEU --indicator owid_co2_per_capita \
  --rule rule:esg:co2-lte-7.5t --value 6.4 --max 7.5 --json
```

---

## 7. Citation & Reproducibility

Every CSV/JSON export from Biruni embeds `snapshot_id`, `world_data_sha256`, and the exact `WeightProfile` so published findings can be reproduced byte-for-byte.

### Recommended Text Citation
> Biruni Open-Source Contributors (2026). *Biruni — Verifiable Glass-Box World Atlas* (Snapshot `<snapshot_id>`, `world_data.json` SHA-256 `<first-12-hex>`, Preset/Profile `<profile_id>`). Data compiled from WHO GHO, World Bank WDI, Our World in Data / Global Carbon Project, Reporters Without Borders, and V-Dem via World Bank Data360. <https://github.com/bhsxchd8x4-glitch/Biruni>

### BibTeX
```bibtex
@software{biruni_atlas_2026,
  title   = {Biruni: Verifiable Glass-Box World Atlas},
  author  = {{Biruni Contributors}},
  year    = {2026},
  url     = {https://github.com/bhsxchd8x4-glitch/Biruni},
  note    = {Deterministic MoonBit scoring core (MIT) and static Svelte 5 PWA (AGPL-3.0-or-later). Cite exact snapshot\_id, world\_data\_sha256, and WeightProfile for full reproducibility.}
}
```
