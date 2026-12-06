# Scoring, Anti-Bias & Verification Model — Biruni

## 1. Guiding Principle
There is no single "objective" score for how livable or successful a country is—the choice and weighting of metrics is inherently value-laden. In the spirit of Al-Biruni's empirical method, **Biruni** strictly separates four layers:
1. **Verified Raw Facts** (with timestamp, publisher, and proof)
2. **Documented Normalization** (anchored percentile or Z-score)
3. **User-Controlled Weighting** (presets + live sliders)
4. **Data Quality & Trust Metadata** (coverage, freshness, method reliability, trust tier)

## 2. Deterministic Scoring Pipeline

### Stage A: Normalization
Each `IndicatorSpec` declares its `polarity` (`HigherIsBetter`, `LowerIsBetter`, or `TargetBand`), `transform` (`Linear` or `Log10`), `unit_scope` (`PerCapita`, `Aggregate`, `Ratio`, `Index`), and `reliability` (`High`, `Medium`, `Experimental`).

Two normalization modes are supported in the MoonBit core:

1. **`AnchoredPercent` (Default, 0–100):**
   Uses documented historical reference anchors `[anchor_min, anchor_max]` (typically 2nd–98th percentile) with **Winsorizing** (clamping extreme outliers) and optional `Log10` scaling for skewed distributions (GDP/capita, CO₂/capita, PM2.5):
   - $x' = \operatorname{clamp}\left(\frac{f(x) - f(v_{\min})}{f(v_{\max}) - f(v_{\min})}, 0, 1\right)$
   - `HigherIsBetter`: $s_i = 100 \cdot x'$
   - `LowerIsBetter`: $s_i = 100 \cdot (1 - x')$
   - `TargetBand(low, high)`: $100$ inside `[low, high]`, smoothly decaying toward `0` as distance outside the band approaches the anchor bounds.
2. **`ZScore` (Analytical Mode, inspired by Ray Dalio's *Great Powers Index*):**
   Expresses each indicator in standard deviations relative to the documented reference mean and standard deviation (`reference_stddev > 0`), sign-aligned by polarity so positive values always mean "better relative to the reference average".

### Stage B: Domain & Overall Aggregation
Indicators are grouped into four balanced domains (`QualityOfLife`, `Economy`, `Ecology`, `RuleOfLawAndMedia`) so an uneven count of indicators in one category cannot drown out others.

Two aggregation modes are selectable:
1. **`Arithmetic` (Default):** Weighted mean over available indicators $I_{\text{avail}}$, renormalizing weights to sum to 1 over available claims:
   $$S_{\text{arith}} = \frac{\sum_{i \in I_{\text{avail}}} w_i \cdot s_i}{\sum_{i \in I_{\text{avail}}} w_i}$$
2. **`Geometric` (Non-Compensatory Mode, `AnchoredPercent` only):** Damped geometric mean with floor $\epsilon = 1.0$ so severe failures in one dimension (e.g., press freedom or rule of law) cannot be easily hidden by extreme wealth:
   $$S_{\text{geom}} = \exp\left(\frac{\sum_{i \in I_{\text{avail}}} w_i \cdot \ln(\max(s_i, 1.0))}{\sum_{i \in I_{\text{avail}}} w_i}\right)$$

## 3. Dalio-Inspired Analytical Extensions
Adapted from the quantitative framework in *Principles for Dealing with the Changing World Order* / *The Great Powers Index* while filtering out subjective or predictive black-box elements:
- **Level + Trajectory (`delta_3y`, `delta_5y`, `TrendDirection`):** A score of 65 rising rapidly tells a very different story than 65 in decline. The core computes deterministic 3-year and 5-year deltas from `Claim.history` and classifies `Improving | Stable | Declining | Unknown` (polarity-aware).
- **Scale Separation (`UnitScope`):** Explicitly tags indicators as `PerCapita`, `Aggregate`, `Ratio`, or `Index` so livability presets never conflate sheer country size with per-capita quality of life.
- **Source Methodology Confidence (`MethodReliability`):** Tags each indicator as `High` (hard measurement), `Medium` (lagged survey/statistical estimate), or `Experimental` (expert/community index).
- **Deliberate Exclusions:** Soft cultural/character scores and 10-year predictive growth forecasts are excluded from v1 to preserve strict verifiability and neutrality.

## 4. Missing & Stale Data Handling
Missing data is often an informative signal (conflict, lack of state transparency) and must **never** be silently filled with `0` or global averages.
- **Coverage Ratio ($C$):** Sum of weights of available valid claims divided by total active weights ($0.0\text{–}1.0$). If $C < \text{min\_coverage\_ratio}$ (default `0.60`), the core returns `ScoreOutcome::InsufficientData`.
- **Freshness Score ($F$):** Weighted age score based on `reference_year - observed_year`. Full freshness (`1.0`) up to 2 years old; linear decay down to `0.2` at 6 years old. Displayed prominently without distorting the raw metric.

## 5. Anti-Bias Guardrails
- **Perspective Presets, No "One True Score":** Start with clearly labeled presets (`Balanced`, `Economic Dynamism`, `Ecology & Climate`, `Freedom & Institutions`). Every preset's exact weight vector is inspectable and editable.
- **Glass-Box Trace:** Every country score expands to `raw_value → anchors → normalized_score → effective_weight → primary_source_url`.
- **Policy Tracking Separation (Phase 2):** Government goals are tracked as verifiable milestones (`Declared`, `Legislated`, `Metric Met/Missed`). Causal explanations ("why did it fail?") are never scored; instead, linked pro/contra evidence citations are shown side-by-side.
- **Publisher Diversity:** Combine independent institutions (World Bank, WHO, RSF, V-Dem, Global Carbon Project) across domains.

## 6. Verification Tiers & Containing the Oracle Problem

| Tier | Enum Variant | Mechanism | Phase | What It Proves |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 0** | `Raw` | Unverified draft | Internal | Never permitted in productive scores |
| **Tier 1** | `AnchoredSnapshot` | Primary URL + fetch timestamp + SHA-256 in Git manifest | **MVP (v1)** | Data immutability and exact reproducibility |
| **Tier 2** | `SignedMultiSource` | Cryptographic signatures (`ed25519` / `ECDSA P-256`) by auditors/agents | Phase 2 | Cryptographic provenance & multi-source corroboration |
| **Tier 3** | `ZkAttested` | Midnight Compact contract + zk-SNARK + nullifier | Phase 3 | Rule compliance or unique eligibility without exposing private raw data or identity |

### Containing the Oracle Problem
ZK proofs cannot magically verify physical reality if an accredited issuer lies. Biruni splits the problem into four parts:
1. **Calculation integrity** → Solved locally by MoonBit + `moon test` (M1.1) and `moon prove` / MARS (M1.4).
2. **Privacy-preserving provenance** → Solved by Midnight selective disclosure (e.g., whistleblowers or corporate threshold proofs).
3. **Sybil & double-voting resistance** → Solved by Midnight unique-human credentials + per-claim cryptographic nullifiers.
4. **Issuer honesty (the remaining oracle gap)** → Mitigated via governance: **multi-source diversity** (requiring independent attesters with differing incentives), **public attester accuracy/correction track records**, and **time-boxed challenge windows** for higher-tier counter-evidence.

## 7. Media Trust Score (Phase 2–3 Design)
Never collapse media trust into a single opaque popularity vote. Separate into two independent signals:
1. **Structural Transparency Index (measurable):** Primary-source linking rate, documented corrections policy, disclosed ownership/funding structure. (In v1, country-level media context starts with RSF Press Freedom overall + 5 sub-contexts.)
2. **Bridging Consensus on Article Claims (Phase 3 + Midnight):**
   - Users submit confirm/dispute signals using an anonymous Midnight ZK proof of unique personhood + per-claim nullifier (blocking bots without doxxing users).
   - Aggregation uses **bridging matrix factorization** (Community Notes model): a confirmation or dispute shifts the trust signal *only* when users who historically disagree across other topics converge in agreement on this specific claim. Partisan brigading mathematically cancels out.
