// Biruni — Documented v2 Perspective Presets (MoonBit 1.0 RC1)
// Starting weight profiles aligned with docs/data-sources.md and docs/architecture.md.
// All 4 presets cover the 17 approved v2 indicators across all 4 domains (5/4/4/4), use
// AnchoredPercent + Arithmetic + min_coverage_ratio=0.60 + AnchoredSnapshot,
// and pass `validate_weight_profile`.

///|
/// Builds a canonical `WeightProfile` for a v2 starting perspective (17 indicators).
fn make_v2_preset(
  profile_id : String,
  owid_co2_per_capita : Double,
  rsf_press_freedom : Double,
  vdem_access_to_justice : Double,
  vdem_accountability : Double,
  vdem_political_corruption : Double,
  wdi_basic_water : Double,
  wdi_cpi_inflation : Double,
  wdi_forest_area : Double,
  wdi_gdp_pcap_ppp : Double,
  wdi_gini_index : Double,
  wdi_internet_users : Double,
  wdi_pm25_air_pollution : Double,
  wdi_protected_areas : Double,
  wdi_renewable_energy_share : Double,
  wdi_under5_mortality : Double,
  wdi_unemployment_ilo : Double,
  who_life_expectancy : Double,
) -> WeightProfile {
  let weights : Map[String, Double] = Map([])
  weights.set("owid_co2_per_capita", owid_co2_per_capita)
  weights.set("rsf_press_freedom", rsf_press_freedom)
  weights.set("vdem_access_to_justice", vdem_access_to_justice)
  weights.set("vdem_accountability", vdem_accountability)
  weights.set("vdem_political_corruption", vdem_political_corruption)
  weights.set("wdi_basic_water", wdi_basic_water)
  weights.set("wdi_cpi_inflation", wdi_cpi_inflation)
  weights.set("wdi_forest_area", wdi_forest_area)
  weights.set("wdi_gdp_pcap_ppp", wdi_gdp_pcap_ppp)
  weights.set("wdi_gini_index", wdi_gini_index)
  weights.set("wdi_internet_users", wdi_internet_users)
  weights.set("wdi_pm25_air_pollution", wdi_pm25_air_pollution)
  weights.set("wdi_protected_areas", wdi_protected_areas)
  weights.set("wdi_renewable_energy_share", wdi_renewable_energy_share)
  weights.set("wdi_under5_mortality", wdi_under5_mortality)
  weights.set("wdi_unemployment_ilo", wdi_unemployment_ilo)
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
/// Returns the 4 documented v2 starting perspective presets:
/// 1. `"balanced"` — equal domain weight (each of the 4 domains sums to 10.0).
/// 2. `"economy"` — emphasis on Economy with a supporting cross-domain baseline.
/// 3. `"ecology"` — emphasis on Ecology & air/water quality with a supporting baseline.
/// 4. `"freedom_and_media"` — emphasis on Rule of Law, Media & anti-corruption with a supporting baseline.
pub fn default_presets() -> Array[WeightProfile] {
  [
    // Balanced: 5-indicator domain (QualityOfLife) = 2.0 each (sum 10.0);
    // 4-indicator domains (Economy, Ecology, RuleOfLawAndMedia) = 2.5 each (sum 10.0).
    // All weights lie on the 0.5 slider grid (0.0..5.0).
    make_v2_preset(
      "balanced",
      2.5, // owid_co2_per_capita (Ecology)
      2.5, // rsf_press_freedom (RuleOfLawAndMedia)
      2.5, // vdem_access_to_justice (RuleOfLawAndMedia)
      2.5, // vdem_accountability (RuleOfLawAndMedia)
      2.5, // vdem_political_corruption (RuleOfLawAndMedia)
      2.0, // wdi_basic_water (QualityOfLife)
      2.5, // wdi_cpi_inflation (Economy)
      2.5, // wdi_forest_area (Ecology)
      2.5, // wdi_gdp_pcap_ppp (Economy)
      2.5, // wdi_gini_index (Economy)
      2.0, // wdi_internet_users (QualityOfLife)
      2.0, // wdi_pm25_air_pollution (QualityOfLife)
      2.5, // wdi_protected_areas (Ecology)
      2.5, // wdi_renewable_energy_share (Ecology)
      2.0, // wdi_under5_mortality (QualityOfLife)
      2.5, // wdi_unemployment_ilo (Economy)
      2.0, // who_life_expectancy (QualityOfLife)
    ),
    // Economy: emphasis on GDP/capita, employment, inflation stability, income equality, and digital/institutional foundations.
    make_v2_preset(
      "economy",
      0.5, // owid_co2_per_capita
      0.5, // rsf_press_freedom
      1.0, // vdem_access_to_justice
      1.0, // vdem_accountability
      1.5, // vdem_political_corruption
      0.5, // wdi_basic_water
      2.0, // wdi_cpi_inflation
      0.5, // wdi_forest_area
      3.0, // wdi_gdp_pcap_ppp
      2.0, // wdi_gini_index
      1.5, // wdi_internet_users
      0.5, // wdi_pm25_air_pollution
      0.5, // wdi_protected_areas
      0.5, // wdi_renewable_energy_share
      0.5, // wdi_under5_mortality
      2.5, // wdi_unemployment_ilo
      1.0, // who_life_expectancy
    ),
    // Ecology: emphasis on CO2/capita, renewable energy, protected areas, forest cover, air & water quality.
    make_v2_preset(
      "ecology",
      3.0, // owid_co2_per_capita
      0.5, // rsf_press_freedom
      0.5, // vdem_access_to_justice
      0.5, // vdem_accountability
      0.5, // vdem_political_corruption
      1.5, // wdi_basic_water
      0.5, // wdi_cpi_inflation
      2.0, // wdi_forest_area
      0.5, // wdi_gdp_pcap_ppp
      0.5, // wdi_gini_index
      0.5, // wdi_internet_users
      2.0, // wdi_pm25_air_pollution
      2.5, // wdi_protected_areas
      3.0, // wdi_renewable_energy_share
      0.5, // wdi_under5_mortality
      0.5, // wdi_unemployment_ilo
      1.0, // who_life_expectancy
    ),
    // Freedom & Media: emphasis on press freedom, accountability, access to justice, anti-corruption, and open internet access.
    make_v2_preset(
      "freedom_and_media",
      0.5, // owid_co2_per_capita
      3.0, // rsf_press_freedom
      2.5, // vdem_access_to_justice
      2.5, // vdem_accountability
      2.5, // vdem_political_corruption
      0.5, // wdi_basic_water
      0.5, // wdi_cpi_inflation
      0.5, // wdi_forest_area
      0.5, // wdi_gdp_pcap_ppp
      1.0, // wdi_gini_index
      1.5, // wdi_internet_users
      0.5, // wdi_pm25_air_pollution
      0.5, // wdi_protected_areas
      0.5, // wdi_renewable_energy_share
      0.5, // wdi_under5_mortality
      0.5, // wdi_unemployment_ilo
      1.0, // who_life_expectancy
    ),
  ]
}
