// Biruni — Documented v1 Perspective Presets (MoonBit 1.0 RC1)
// Starting weight profiles aligned with docs/data-sources.md and docs/architecture.md.
// All 4 presets cover the 10 approved v1 indicators across all 4 domains, use
// AnchoredPercent + Arithmetic + min_coverage_ratio=0.60 + AnchoredSnapshot,
// and pass `validate_weight_profile`.

///|
/// Builds a canonical `WeightProfile` for a v1 starting perspective.
fn make_v1_preset(
  profile_id : String,
  owid_co2_per_capita : Double,
  rsf_press_freedom : Double,
  vdem_access_to_justice : Double,
  vdem_accountability : Double,
  wdi_cpi_inflation : Double,
  wdi_gdp_pcap_ppp : Double,
  wdi_gini_index : Double,
  wdi_pm25_air_pollution : Double,
  wdi_renewable_energy_share : Double,
  who_life_expectancy : Double,
) -> WeightProfile {
  let weights : Map[String, Double] = Map([])
  weights.set("owid_co2_per_capita", owid_co2_per_capita)
  weights.set("rsf_press_freedom", rsf_press_freedom)
  weights.set("vdem_access_to_justice", vdem_access_to_justice)
  weights.set("vdem_accountability", vdem_accountability)
  weights.set("wdi_cpi_inflation", wdi_cpi_inflation)
  weights.set("wdi_gdp_pcap_ppp", wdi_gdp_pcap_ppp)
  weights.set("wdi_gini_index", wdi_gini_index)
  weights.set("wdi_pm25_air_pollution", wdi_pm25_air_pollution)
  weights.set("wdi_renewable_energy_share", wdi_renewable_energy_share)
  weights.set("who_life_expectancy", who_life_expectancy)
  {
    profile_id,
    normalization: AnchoredPercent,
    aggregation: Arithmetic,
    min_coverage_ratio: 0.60,
    min_trust_tier: AnchoredSnapshot,
    indicator_weights: weights,
  }
}

///|
/// Returns the 4 documented v1 starting perspective presets:
/// 1. `"balanced"` — equal domain weight (each of the 4 domains sums to 3.0).
/// 2. `"economy"` — emphasis on Economy with a supporting cross-domain baseline.
/// 3. `"ecology"` — emphasis on Ecology & air quality with a supporting baseline.
/// 4. `"freedom_and_media"` — emphasis on Rule of Law & Media with a supporting baseline.
pub fn default_presets() -> Array[WeightProfile] {
  [
    // Balanced: 2-indicator domains (QualityOfLife, Ecology) = 1.5 each (sum 3.0);
    // 3-indicator domains (Economy, RuleOfLawAndMedia) = 1.0 each (sum 3.0).
    make_v1_preset(
      "balanced",
      1.5, // owid_co2_per_capita (Ecology)
      1.0, // rsf_press_freedom (RuleOfLawAndMedia)
      1.0, // vdem_access_to_justice (RuleOfLawAndMedia)
      1.0, // vdem_accountability (RuleOfLawAndMedia)
      1.0, // wdi_cpi_inflation (Economy)
      1.0, // wdi_gdp_pcap_ppp (Economy)
      1.0, // wdi_gini_index (Economy)
      1.5, // wdi_pm25_air_pollution (QualityOfLife)
      1.5, // wdi_renewable_energy_share (Ecology)
      1.5, // who_life_expectancy (QualityOfLife)
    ),
    // Economy: emphasis on GDP/capita, inflation stability, and income equality.
    make_v1_preset(
      "economy",
      0.5, // owid_co2_per_capita
      0.5, // rsf_press_freedom
      1.0, // vdem_access_to_justice
      1.0, // vdem_accountability
      2.0, // wdi_cpi_inflation
      3.0, // wdi_gdp_pcap_ppp
      2.0, // wdi_gini_index
      0.5, // wdi_pm25_air_pollution
      0.5, // wdi_renewable_energy_share
      1.0, // who_life_expectancy
    ),
    // Ecology: emphasis on CO2 per capita, renewable energy share, and PM2.5 air quality.
    make_v1_preset(
      "ecology",
      3.0, // owid_co2_per_capita
      0.5, // rsf_press_freedom
      0.5, // vdem_access_to_justice
      0.5, // vdem_accountability
      0.5, // wdi_cpi_inflation
      0.5, // wdi_gdp_pcap_ppp
      0.5, // wdi_gini_index
      2.0, // wdi_pm25_air_pollution
      3.0, // wdi_renewable_energy_share
      1.0, // who_life_expectancy
    ),
    // Freedom & Media: emphasis on press freedom, accountability, and access to justice.
    make_v1_preset(
      "freedom_and_media",
      0.5, // owid_co2_per_capita
      3.0, // rsf_press_freedom
      2.5, // vdem_access_to_justice
      2.5, // vdem_accountability
      0.5, // wdi_cpi_inflation
      0.5, // wdi_gdp_pcap_ppp
      1.0, // wdi_gini_index
      0.5, // wdi_pm25_air_pollution
      0.5, // wdi_renewable_energy_share
      1.0, // who_life_expectancy
    ),
  ]
}
