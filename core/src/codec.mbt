// Biruni — Canonical JSON Codec (MoonBit 1.0 RC1)
// Deterministic, wire-compatible JSON serialization & deserialization aligned
// with @biruni/schema, data/world_data.example.json, and data/manifest.example.json.

// ============================================================================
// 1. Low-Level JSON Helpers
// ============================================================================

///|
fn parse_json_root(raw : String) -> Result[Json, CoreError] {
  try {
    let parsed = @json.parse(raw, reject_duplicate_keys=true)
    Ok(parsed)
  } catch {
    err => Err(make_core_error("JSON_PARSE_ERROR", err.to_string(), Some("$")))
  }
}

///|
fn decode_error(message : String, path : String) -> CoreError {
  make_core_error("JSON_DECODE_ERROR", message, Some(path))
}

///|
fn expect_object(
  json : Json,
  path : String,
) -> Result[Map[String, Json], CoreError] {
  match json {
    Object(obj) => Ok(obj)
    _ => Err(decode_error("expected JSON object", path))
  }
}

///|
fn expect_array(json : Json, path : String) -> Result[Array[Json], CoreError] {
  match json {
    Array(arr) => Ok(arr)
    _ => Err(decode_error("expected JSON array", path))
  }
}

///|
fn expect_string(json : Json, path : String) -> Result[String, CoreError] {
  match json {
    String(s) => Ok(s)
    _ => Err(decode_error("expected JSON string", path))
  }
}

///|
fn expect_double(json : Json, path : String) -> Result[Double, CoreError] {
  match json {
    Number(n, ..) =>
      if n.is_finite() {
        Ok(if n == 0.0 { 0.0 } else { n })
      } else {
        Err(
          make_core_error(
            "NON_FINITE_NUMBER",
            "expected finite JSON number",
            Some(path),
          ),
        )
      }
    _ => Err(decode_error("expected JSON number", path))
  }
}

///|
fn expect_int(json : Json, path : String) -> Result[Int, CoreError] {
  match json {
    Number(n, ..) =>
      if n.is_finite() &&
        n.floor() == n &&
        n >= -2147483648.0 &&
        n <= 2147483647.0 {
        Ok(n.to_int())
      } else {
        Err(decode_error("expected 32-bit integer JSON number", path))
      }
    _ => Err(decode_error("expected JSON integer", path))
  }
}

///|
fn get_required_field(
  obj : Map[String, Json],
  key : String,
  path : String,
) -> Result[Json, CoreError] {
  match obj.get(key) {
    Some(val) => Ok(val)
    None =>
      Err(
        decode_error("missing required field '\{key}'", "\{path}.\{key}"),
      )
  }
}

///|
fn get_required_string(
  obj : Map[String, Json],
  key : String,
  path : String,
) -> Result[String, CoreError] {
  let field_path = "\{path}.\{key}"
  match get_required_field(obj, key, path) {
    Ok(v) => expect_string(v, field_path)
    Err(e) => Err(e)
  }
}

///|
fn get_required_double(
  obj : Map[String, Json],
  key : String,
  path : String,
) -> Result[Double, CoreError] {
  let field_path = "\{path}.\{key}"
  match get_required_field(obj, key, path) {
    Ok(v) => expect_double(v, field_path)
    Err(e) => Err(e)
  }
}

///|
fn get_required_int(
  obj : Map[String, Json],
  key : String,
  path : String,
) -> Result[Int, CoreError] {
  let field_path = "\{path}.\{key}"
  match get_required_field(obj, key, path) {
    Ok(v) => expect_int(v, field_path)
    Err(e) => Err(e)
  }
}

///|
fn get_optional_string(
  obj : Map[String, Json],
  key : String,
  path : String,
) -> Result[String?, CoreError] {
  let field_path = "\{path}.\{key}"
  match obj.get(key) {
    None | Some(Null) => Ok(None)
    Some(v) =>
      match expect_string(v, field_path) {
        Ok(s) => Ok(Some(s))
        Err(e) => Err(e)
      }
  }
}

///|
fn get_optional_double(
  obj : Map[String, Json],
  key : String,
  path : String,
) -> Result[Double?, CoreError] {
  let field_path = "\{path}.\{key}"
  match obj.get(key) {
    None | Some(Null) => Ok(None)
    Some(v) =>
      match expect_double(v, field_path) {
        Ok(n) => Ok(Some(n))
        Err(e) => Err(e)
      }
  }
}

///|
fn get_optional_int(
  obj : Map[String, Json],
  key : String,
  path : String,
) -> Result[Int?, CoreError] {
  let field_path = "\{path}.\{key}"
  match obj.get(key) {
    None | Some(Null) => Ok(None)
    Some(v) =>
      match expect_int(v, field_path) {
        Ok(n) => Ok(Some(n))
        Err(e) => Err(e)
      }
  }
}

///|
fn finite_json_number(value : Double, path : String) -> Result[Json, CoreError] {
  if !value.is_finite() {
    return Err(
      make_core_error(
        "NON_FINITE_NUMBER",
        "cannot encode non-finite float to JSON",
        Some(path),
      ),
    )
  }
  let normalized = if value == 0.0 { 0.0 } else { value }
  Ok(Json::number(normalized))
}

///|
fn optional_double_to_json(
  value : Double?,
  path : String,
) -> Result[Json, CoreError] {
  match value {
    None => Ok(Json::null())
    Some(v) => finite_json_number(v, path)
  }
}

///|
fn optional_int_to_json(value : Int?) -> Json {
  match value {
    None => Json::null()
    Some(v) => Json::number(v.to_double())
  }
}

///|
fn optional_string_to_json(value : String?) -> Json {
  match value {
    None => Json::null()
    Some(s) => Json::string(s)
  }
}

///|
fn double_map_to_json(
  map : Map[String, Double],
  path : String,
) -> Result[Json, CoreError] {
  let keys : Array[String] = []
  for k in map.keys() {
    keys.push(k)
  }
  keys.sort()
  let out : Map[String, Json] = Map([])
  for k in keys {
    match map.get(k) {
      Some(v) =>
        match finite_json_number(v, "\{path}.\{k}") {
          Ok(jv) => out.set(k, jv)
          Err(e) => return Err(e)
        }
      None => ()
    }
  }
  Ok(Json::object(out))
}

///|
fn double_map_from_json(
  json : Json,
  path : String,
) -> Result[Map[String, Double], CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let keys : Array[String] = []
  for k in obj.keys() {
    keys.push(k)
  }
  keys.sort()
  let out : Map[String, Double] = Map([])
  for k in keys {
    match obj.get(k) {
      Some(v) =>
        match expect_double(v, "\{path}.\{k}") {
          Ok(num) => out.set(k, num)
          Err(e) => return Err(e)
        }
      None => ()
    }
  }
  Ok(out)
}

// ============================================================================
// 2. Simple Enums (PascalCase Strings)
// ============================================================================

///|
fn trust_tier_to_json(tier : TrustTier) -> Json {
  Json::string(
    match tier {
      Raw => "Raw"
      AnchoredSnapshot => "AnchoredSnapshot"
      SignedMultiSource => "SignedMultiSource"
      ZkAttested => "ZkAttested"
    },
  )
}

///|
fn trust_tier_from_json(
  json : Json,
  path : String,
) -> Result[TrustTier, CoreError] {
  let s = match expect_string(json, path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  match s {
    "Raw" => Ok(Raw)
    "AnchoredSnapshot" => Ok(AnchoredSnapshot)
    "SignedMultiSource" => Ok(SignedMultiSource)
    "ZkAttested" => Ok(ZkAttested)
    _ => Err(decode_error("unknown TrustTier: \{s}", path))
  }
}

///|
fn domain_to_json(domain : Domain) -> Json {
  Json::string(
    match domain {
      QualityOfLife => "QualityOfLife"
      Economy => "Economy"
      Ecology => "Ecology"
      RuleOfLawAndMedia => "RuleOfLawAndMedia"
    },
  )
}

///|
fn domain_from_json(json : Json, path : String) -> Result[Domain, CoreError] {
  let s = match expect_string(json, path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  match s {
    "QualityOfLife" => Ok(QualityOfLife)
    "Economy" => Ok(Economy)
    "Ecology" => Ok(Ecology)
    "RuleOfLawAndMedia" => Ok(RuleOfLawAndMedia)
    _ => Err(decode_error("unknown Domain: \{s}", path))
  }
}

///|
fn scale_transform_to_json(transform : ScaleTransform) -> Json {
  Json::string(
    match transform {
      Linear => "Linear"
      Log10 => "Log10"
    },
  )
}

///|
fn scale_transform_from_json(
  json : Json,
  path : String,
) -> Result[ScaleTransform, CoreError] {
  let s = match expect_string(json, path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  match s {
    "Linear" => Ok(Linear)
    "Log10" => Ok(Log10)
    _ => Err(decode_error("unknown ScaleTransform: \{s}", path))
  }
}

///|
fn unit_scope_to_json(scope : UnitScope) -> Json {
  Json::string(
    match scope {
      PerCapita => "PerCapita"
      Aggregate => "Aggregate"
      Ratio => "Ratio"
      Index => "Index"
    },
  )
}

///|
fn unit_scope_from_json(
  json : Json,
  path : String,
) -> Result[UnitScope, CoreError] {
  let s = match expect_string(json, path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  match s {
    "PerCapita" => Ok(PerCapita)
    "Aggregate" => Ok(Aggregate)
    "Ratio" => Ok(Ratio)
    "Index" => Ok(Index)
    _ => Err(decode_error("unknown UnitScope: \{s}", path))
  }
}

///|
fn method_reliability_to_json(rel : MethodReliability) -> Json {
  Json::string(
    match rel {
      High => "High"
      Medium => "Medium"
      Experimental => "Experimental"
    },
  )
}

///|
fn method_reliability_from_json(
  json : Json,
  path : String,
) -> Result[MethodReliability, CoreError] {
  let s = match expect_string(json, path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  match s {
    "High" => Ok(High)
    "Medium" => Ok(Medium)
    "Experimental" => Ok(Experimental)
    _ => Err(decode_error("unknown MethodReliability: \{s}", path))
  }
}

///|
fn entity_kind_to_json(kind : EntityKind) -> Json {
  Json::string(
    match kind {
      Country => "Country"
      Organization => "Organization"
      MediaOutlet => "MediaOutlet"
      Event => "Event"
    },
  )
}

///|
fn entity_kind_from_json(
  json : Json,
  path : String,
) -> Result[EntityKind, CoreError] {
  let s = match expect_string(json, path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  match s {
    "Country" => Ok(Country)
    "Organization" => Ok(Organization)
    "MediaOutlet" => Ok(MediaOutlet)
    "Event" => Ok(Event)
    _ => Err(decode_error("unknown EntityKind: \{s}", path))
  }
}

///|
fn normalization_mode_to_json(mode : NormalizationMode) -> Json {
  Json::string(
    match mode {
      AnchoredPercent => "AnchoredPercent"
      ZScore => "ZScore"
    },
  )
}

///|
fn normalization_mode_from_json(
  json : Json,
  path : String,
) -> Result[NormalizationMode, CoreError] {
  let s = match expect_string(json, path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  match s {
    "AnchoredPercent" => Ok(AnchoredPercent)
    "ZScore" => Ok(ZScore)
    _ => Err(decode_error("unknown NormalizationMode: \{s}", path))
  }
}

///|
fn aggregation_mode_to_json(mode : AggregationMode) -> Json {
  Json::string(
    match mode {
      Arithmetic => "Arithmetic"
      Geometric => "Geometric"
    },
  )
}

///|
fn aggregation_mode_from_json(
  json : Json,
  path : String,
) -> Result[AggregationMode, CoreError] {
  let s = match expect_string(json, path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  match s {
    "Arithmetic" => Ok(Arithmetic)
    "Geometric" => Ok(Geometric)
    _ => Err(decode_error("unknown AggregationMode: \{s}", path))
  }
}

///|
fn trend_direction_to_json(dir : TrendDirection) -> Json {
  Json::string(
    match dir {
      Improving => "Improving"
      Stable => "Stable"
      Declining => "Declining"
      Unknown => "Unknown"
    },
  )
}

///|
fn trend_direction_from_json(
  json : Json,
  path : String,
) -> Result[TrendDirection, CoreError] {
  let s = match expect_string(json, path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  match s {
    "Improving" => Ok(Improving)
    "Stable" => Ok(Stable)
    "Declining" => Ok(Declining)
    "Unknown" => Ok(Unknown)
    _ => Err(decode_error("unknown TrendDirection: \{s}", path))
  }
}

// ============================================================================
// 3. Tagged Unions ("type" Discriminator + Flat Fields)
// ============================================================================

///|
fn polarity_to_json(polarity : Polarity, path : String) -> Result[Json, CoreError] {
  let obj : Map[String, Json] = Map([])
  match polarity {
    HigherIsBetter => obj.set("type", Json::string("HigherIsBetter"))
    LowerIsBetter => obj.set("type", Json::string("LowerIsBetter"))
    TargetBand(low, high) => {
      obj.set("type", Json::string("TargetBand"))
      match finite_json_number(low, "\{path}.low") {
        Ok(v) => obj.set("low", v)
        Err(e) => return Err(e)
      }
      match finite_json_number(high, "\{path}.high") {
        Ok(v) => obj.set("high", v)
        Err(e) => return Err(e)
      }
    }
  }
  Ok(Json::object(obj))
}

///|
fn polarity_from_json(
  json : Json,
  path : String,
) -> Result[Polarity, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let tag = match get_required_string(obj, "type", path) {
    Ok(t) => t
    Err(e) => return Err(e)
  }
  match tag {
    "HigherIsBetter" => Ok(HigherIsBetter)
    "LowerIsBetter" => Ok(LowerIsBetter)
    "TargetBand" => {
      let low = match get_required_double(obj, "low", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      let high = match get_required_double(obj, "high", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      Ok(TargetBand(low, high))
    }
    _ => Err(decode_error("unknown Polarity type: \{tag}", "\{path}.type"))
  }
}

///|
fn verification_payload_to_json(payload : VerificationPayload) -> Json {
  let obj : Map[String, Json] = Map([])
  match payload {
    SourceUrlHash(p) => {
      obj.set("type", Json::string("SourceUrlHash"))
      obj.set("source_url", Json::string(p.source_url))
      obj.set("fetched_at_utc", Json::string(p.fetched_at_utc))
      obj.set("payload_sha256", Json::string(p.payload_sha256))
    }
    CryptographicSignature(p) => {
      obj.set("type", Json::string("CryptographicSignature"))
      obj.set("attester_id", Json::string(p.attester_id))
      obj.set("algorithm", Json::string(p.algorithm))
      obj.set("signature_hex", Json::string(p.signature_hex))
      obj.set("signed_at_utc", Json::string(p.signed_at_utc))
    }
    MidnightZk(p) => {
      obj.set("type", Json::string("MidnightZk"))
      obj.set("network", Json::string(p.network))
      obj.set("contract_id", Json::string(p.contract_id))
      obj.set("tx_ref", Json::string(p.tx_ref))
      obj.set("nullifier_hash", Json::string(p.nullifier_hash))
      obj.set("verified_rule_id", Json::string(p.verified_rule_id))
    }
  }
  Json::object(obj)
}

///|
fn verification_payload_from_json(
  json : Json,
  path : String,
) -> Result[VerificationPayload, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let tag = match get_required_string(obj, "type", path) {
    Ok(t) => t
    Err(e) => return Err(e)
  }
  match tag {
    "SourceUrlHash" => {
      let source_url = match get_required_string(obj, "source_url", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      let fetched_at_utc = match
        get_required_string(obj, "fetched_at_utc", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      let payload_sha256 = match
        get_required_string(obj, "payload_sha256", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      Ok(SourceUrlHash({ source_url, fetched_at_utc, payload_sha256 }))
    }
    "CryptographicSignature" => {
      let attester_id = match get_required_string(obj, "attester_id", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      let algorithm = match get_required_string(obj, "algorithm", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      let signature_hex = match
        get_required_string(obj, "signature_hex", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      let signed_at_utc = match
        get_required_string(obj, "signed_at_utc", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      Ok(
        CryptographicSignature({
          attester_id,
          algorithm,
          signature_hex,
          signed_at_utc,
        }),
      )
    }
    "MidnightZk" => {
      let network = match get_required_string(obj, "network", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      let contract_id = match get_required_string(obj, "contract_id", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      let tx_ref = match get_required_string(obj, "tx_ref", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      let nullifier_hash = match
        get_required_string(obj, "nullifier_hash", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      let verified_rule_id = match
        get_required_string(obj, "verified_rule_id", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      Ok(
        MidnightZk({
          network,
          contract_id,
          tx_ref,
          nullifier_hash,
          verified_rule_id,
        }),
      )
    }
    _ =>
      Err(
        decode_error(
          "unknown VerificationPayload type: \{tag}",
          "\{path}.type",
        ),
      )
  }
}

///|
fn verification_ref_to_json(proof : VerificationRef) -> Json {
  let obj : Map[String, Json] = Map([])
  obj.set("tier", trust_tier_to_json(proof.tier))
  obj.set("payload", verification_payload_to_json(proof.payload))
  Json::object(obj)
}

///|
fn verification_ref_from_json(
  json : Json,
  path : String,
) -> Result[VerificationRef, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let tier_json = match get_required_field(obj, "tier", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let tier = match trust_tier_from_json(tier_json, "\{path}.tier") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let payload_json = match get_required_field(obj, "payload", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let payload = match
    verification_payload_from_json(payload_json, "\{path}.payload") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  Ok({ tier, payload })
}

///|
fn verification_refs_from_json(
  json : Json,
  path : String,
) -> Result[Array[VerificationRef], CoreError] {
  let arr = match expect_array(json, path) {
    Ok(a) => a
    Err(e) => return Err(e)
  }
  let out : Array[VerificationRef] = []
  for i, item in arr {
    match verification_ref_from_json(item, "\{path}[\{i}]") {
      Ok(r) => out.push(r)
      Err(e) => return Err(e)
    }
  }
  Ok(out)
}

///|
fn insufficient_reason_to_json(
  reason : InsufficientReason,
  path : String,
) -> Result[Json, CoreError] {
  let obj : Map[String, Json] = Map([])
  match reason {
    CoverageBelowThreshold(actual, required) => {
      obj.set("type", Json::string("CoverageBelowThreshold"))
      match finite_json_number(actual, "\{path}.actual") {
        Ok(v) => obj.set("actual", v)
        Err(e) => return Err(e)
      }
      match finite_json_number(required, "\{path}.required") {
        Ok(v) => obj.set("required", v)
        Err(e) => return Err(e)
      }
    }
    NoValidClaims => obj.set("type", Json::string("NoValidClaims"))
    AllWeightsZero => obj.set("type", Json::string("AllWeightsZero"))
  }
  Ok(Json::object(obj))
}

///|
fn insufficient_reason_from_json(
  json : Json,
  path : String,
) -> Result[InsufficientReason, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let tag = match get_required_string(obj, "type", path) {
    Ok(t) => t
    Err(e) => return Err(e)
  }
  match tag {
    "CoverageBelowThreshold" => {
      let actual = match get_required_double(obj, "actual", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      let required = match get_required_double(obj, "required", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      Ok(CoverageBelowThreshold(actual, required))
    }
    "NoValidClaims" => Ok(NoValidClaims)
    "AllWeightsZero" => Ok(AllWeightsZero)
    _ =>
      Err(
        decode_error("unknown InsufficientReason type: \{tag}", "\{path}.type"),
      )
  }
}

// ============================================================================
// 4. WorldSnapshot & Domain Structs
// ============================================================================

///|
fn indicator_spec_to_json(
  spec : IndicatorSpec,
  path : String,
) -> Result[Json, CoreError] {
  let obj : Map[String, Json] = Map([])
  obj.set("id", Json::string(spec.id))
  obj.set("domain", domain_to_json(spec.domain))
  obj.set("label", Json::string(spec.label))
  obj.set("unit", Json::string(spec.unit))
  obj.set("unit_scope", unit_scope_to_json(spec.unit_scope))
  match polarity_to_json(spec.polarity, "\{path}.polarity") {
    Ok(p) => obj.set("polarity", p)
    Err(e) => return Err(e)
  }
  obj.set("transform", scale_transform_to_json(spec.transform))
  obj.set("reliability", method_reliability_to_json(spec.reliability))
  match finite_json_number(spec.anchor_min, "\{path}.anchor_min") {
    Ok(v) => obj.set("anchor_min", v)
    Err(e) => return Err(e)
  }
  match finite_json_number(spec.anchor_max, "\{path}.anchor_max") {
    Ok(v) => obj.set("anchor_max", v)
    Err(e) => return Err(e)
  }
  match finite_json_number(spec.reference_mean, "\{path}.reference_mean") {
    Ok(v) => obj.set("reference_mean", v)
    Err(e) => return Err(e)
  }
  match finite_json_number(spec.reference_stddev, "\{path}.reference_stddev") {
    Ok(v) => obj.set("reference_stddev", v)
    Err(e) => return Err(e)
  }
  obj.set("publisher", Json::string(spec.publisher))
  obj.set("license", Json::string(spec.license))
  obj.set("methodology_url", Json::string(spec.methodology_url))
  Ok(Json::object(obj))
}

///|
fn indicator_spec_from_json(
  json : Json,
  path : String,
) -> Result[IndicatorSpec, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let id = match get_required_string(obj, "id", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let domain_json = match get_required_field(obj, "domain", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let domain = match domain_from_json(domain_json, "\{path}.domain") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let label = match get_required_string(obj, "label", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let unit = match get_required_string(obj, "unit", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let unit_scope_json = match get_required_field(obj, "unit_scope", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let unit_scope = match
    unit_scope_from_json(unit_scope_json, "\{path}.unit_scope") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let polarity_json = match get_required_field(obj, "polarity", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let polarity = match polarity_from_json(polarity_json, "\{path}.polarity") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let transform_json = match get_required_field(obj, "transform", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let transform = match
    scale_transform_from_json(transform_json, "\{path}.transform") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let reliability_json = match get_required_field(obj, "reliability", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let reliability = match
    method_reliability_from_json(reliability_json, "\{path}.reliability") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let anchor_min = match get_required_double(obj, "anchor_min", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let anchor_max = match get_required_double(obj, "anchor_max", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let reference_mean = match get_required_double(obj, "reference_mean", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let reference_stddev = match
    get_required_double(obj, "reference_stddev", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let publisher = match get_required_string(obj, "publisher", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let license = match get_required_string(obj, "license", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let methodology_url = match
    get_required_string(obj, "methodology_url", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  Ok({
    id,
    domain,
    label,
    unit,
    unit_scope,
    polarity,
    transform,
    reliability,
    anchor_min,
    anchor_max,
    reference_mean,
    reference_stddev,
    publisher,
    license,
    methodology_url,
  })
}

///|
fn historical_point_to_json(
  pt : HistoricalPoint,
  path : String,
) -> Result[Json, CoreError] {
  let obj : Map[String, Json] = Map([])
  obj.set("year", Json::number(pt.year.to_double()))
  match finite_json_number(pt.value, "\{path}.value") {
    Ok(v) => obj.set("value", v)
    Err(e) => return Err(e)
  }
  Ok(Json::object(obj))
}

///|
fn historical_point_from_json(
  json : Json,
  path : String,
) -> Result[HistoricalPoint, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let year = match get_required_int(obj, "year", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let value = match get_required_double(obj, "value", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  Ok({ year, value })
}

///|
fn claim_to_json(claim : Claim, path : String) -> Result[Json, CoreError] {
  let obj : Map[String, Json] = Map([])
  obj.set("claim_id", Json::string(claim.claim_id))
  obj.set("indicator_id", Json::string(claim.indicator_id))
  match finite_json_number(claim.value, "\{path}.value") {
    Ok(v) => obj.set("value", v)
    Err(e) => return Err(e)
  }
  obj.set("observed_year", Json::number(claim.observed_year.to_double()))
  let sorted_history = claim.history.copy()
  sorted_history.sort_by(fn(a, b) {
    let cmp = a.year.compare(b.year)
    if cmp != 0 {
      cmp
    } else {
      a.value.total_compare(b.value)
    }
  })
  let history_json : Array[Json] = []
  for i, pt in sorted_history {
    match historical_point_to_json(pt, "\{path}.history[\{i}]") {
      Ok(j) => history_json.push(j)
      Err(e) => return Err(e)
    }
  }
  obj.set("history", Json::array(history_json))
  let proofs_json : Array[Json] = []
  for p in claim.proofs {
    proofs_json.push(verification_ref_to_json(p))
  }
  obj.set("proofs", Json::array(proofs_json))
  Ok(Json::object(obj))
}

///|
fn claim_from_json(json : Json, path : String) -> Result[Claim, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let claim_id = match get_required_string(obj, "claim_id", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let indicator_id = match get_required_string(obj, "indicator_id", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let value = match get_required_double(obj, "value", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let observed_year = match get_required_int(obj, "observed_year", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let history_json = match get_required_field(obj, "history", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let history_arr = match expect_array(history_json, "\{path}.history") {
    Ok(a) => a
    Err(e) => return Err(e)
  }
  let history : Array[HistoricalPoint] = []
  for i, item in history_arr {
    match historical_point_from_json(item, "\{path}.history[\{i}]") {
      Ok(pt) => history.push(pt)
      Err(e) => return Err(e)
    }
  }
  let proofs_json = match get_required_field(obj, "proofs", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let proofs = match verification_refs_from_json(proofs_json, "\{path}.proofs") {
    Ok(p) => p
    Err(e) => return Err(e)
  }
  Ok({ claim_id, indicator_id, value, observed_year, history, proofs })
}

///|
fn entity_record_to_json(
  entity : EntityRecord,
  path : String,
) -> Result[Json, CoreError] {
  let obj : Map[String, Json] = Map([])
  obj.set("id", Json::string(entity.id))
  obj.set("kind", entity_kind_to_json(entity.kind))
  obj.set("name", Json::string(entity.name))
  obj.set("region", Json::string(entity.region))
  let sorted_claims = entity.claims.copy()
  sorted_claims.sort_by(fn(a, b) { a.indicator_id.compare(b.indicator_id) })
  let claims_json : Array[Json] = []
  for i, claim in sorted_claims {
    match claim_to_json(claim, "\{path}.claims[\{i}]") {
      Ok(j) => claims_json.push(j)
      Err(e) => return Err(e)
    }
  }
  obj.set("claims", Json::array(claims_json))
  Ok(Json::object(obj))
}

///|
fn entity_record_from_json(
  json : Json,
  path : String,
) -> Result[EntityRecord, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let id = match get_required_string(obj, "id", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let kind_json = match get_required_field(obj, "kind", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let kind = match entity_kind_from_json(kind_json, "\{path}.kind") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let name = match get_required_string(obj, "name", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let region = match get_required_string(obj, "region", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let claims_json = match get_required_field(obj, "claims", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let claims_arr = match expect_array(claims_json, "\{path}.claims") {
    Ok(a) => a
    Err(e) => return Err(e)
  }
  let claims : Array[Claim] = []
  for i, item in claims_arr {
    match claim_from_json(item, "\{path}.claims[\{i}]") {
      Ok(c) => claims.push(c)
      Err(e) => return Err(e)
    }
  }
  Ok({ id, kind, name, region, claims })
}

///|
/// Serializes a `WorldSnapshot` to canonical deterministic JSON.
pub fn encode_world_snapshot(
  snapshot : WorldSnapshot,
) -> Result[String, CoreError] {
  let obj : Map[String, Json] = Map([])
  obj.set("schema_version", Json::string(snapshot.schema_version))
  obj.set("snapshot_id", Json::string(snapshot.snapshot_id))
  obj.set("reference_year", Json::number(snapshot.reference_year.to_double()))

  let sorted_indicators = snapshot.indicators.copy()
  sorted_indicators.sort_by(fn(a, b) { a.id.compare(b.id) })
  let indicators_json : Array[Json] = []
  for i, spec in sorted_indicators {
    match indicator_spec_to_json(spec, "$.indicators[\{i}]") {
      Ok(j) => indicators_json.push(j)
      Err(e) => return Err(e)
    }
  }
  obj.set("indicators", Json::array(indicators_json))

  let sorted_entities = snapshot.entities.copy()
  sorted_entities.sort_by(fn(a, b) { a.id.compare(b.id) })
  let entities_json : Array[Json] = []
  for i, entity in sorted_entities {
    match entity_record_to_json(entity, "$.entities[\{i}]") {
      Ok(j) => entities_json.push(j)
      Err(e) => return Err(e)
    }
  }
  obj.set("entities", Json::array(entities_json))
  Ok(Json::object(obj).stringify())
}

///|
/// Deserializes a `WorldSnapshot` from a JSON string.
pub fn decode_world_snapshot(raw : String) -> Result[WorldSnapshot, CoreError] {
  let root = match parse_json_root(raw) {
    Ok(j) => j
    Err(e) => return Err(e)
  }
  let obj = match expect_object(root, "$") {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let schema_version = match get_required_string(obj, "schema_version", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let snapshot_id = match get_required_string(obj, "snapshot_id", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let reference_year = match get_required_int(obj, "reference_year", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let indicators_json = match get_required_field(obj, "indicators", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let indicators_arr = match expect_array(indicators_json, "$.indicators") {
    Ok(a) => a
    Err(e) => return Err(e)
  }
  let indicators : Array[IndicatorSpec] = []
  for i, item in indicators_arr {
    match indicator_spec_from_json(item, "$.indicators[\{i}]") {
      Ok(spec) => indicators.push(spec)
      Err(e) => return Err(e)
    }
  }
  let entities_json = match get_required_field(obj, "entities", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let entities_arr = match expect_array(entities_json, "$.entities") {
    Ok(a) => a
    Err(e) => return Err(e)
  }
  let entities : Array[EntityRecord] = []
  for i, item in entities_arr {
    match entity_record_from_json(item, "$.entities[\{i}]") {
      Ok(ent) => entities.push(ent)
      Err(e) => return Err(e)
    }
  }
  Ok({ schema_version, snapshot_id, reference_year, indicators, entities })
}

// ============================================================================
// 5. WeightProfile
// ============================================================================

///|
fn weight_profile_to_json(
  profile : WeightProfile,
  path : String,
) -> Result[Json, CoreError] {
  let obj : Map[String, Json] = Map([])
  obj.set("profile_id", Json::string(profile.profile_id))
  obj.set("normalization", normalization_mode_to_json(profile.normalization))
  obj.set("aggregation", aggregation_mode_to_json(profile.aggregation))
  match
    finite_json_number(profile.min_coverage_ratio, "\{path}.min_coverage_ratio") {
    Ok(v) => obj.set("min_coverage_ratio", v)
    Err(e) => return Err(e)
  }
  obj.set("min_trust_tier", trust_tier_to_json(profile.min_trust_tier))
  match
    double_map_to_json(profile.indicator_weights, "\{path}.indicator_weights") {
    Ok(m) => obj.set("indicator_weights", m)
    Err(e) => return Err(e)
  }
  Ok(Json::object(obj))
}

///|
fn weight_profile_from_json(
  json : Json,
  path : String,
) -> Result[WeightProfile, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let profile_id = match get_required_string(obj, "profile_id", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let norm_json = match get_required_field(obj, "normalization", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let normalization = match
    normalization_mode_from_json(norm_json, "\{path}.normalization") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let agg_json = match get_required_field(obj, "aggregation", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let aggregation = match
    aggregation_mode_from_json(agg_json, "\{path}.aggregation") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let min_coverage_ratio = match
    get_required_double(obj, "min_coverage_ratio", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let tier_json = match get_required_field(obj, "min_trust_tier", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let min_trust_tier = match
    trust_tier_from_json(tier_json, "\{path}.min_trust_tier") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let weights_json = match get_required_field(obj, "indicator_weights", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let indicator_weights = match
    double_map_from_json(weights_json, "\{path}.indicator_weights") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  Ok({
    profile_id,
    normalization,
    aggregation,
    min_coverage_ratio,
    min_trust_tier,
    indicator_weights,
  })
}

///|
/// Serializes a `WeightProfile` to canonical deterministic JSON with sorted weight keys.
pub fn encode_weight_profile(
  profile : WeightProfile,
) -> Result[String, CoreError] {
  match weight_profile_to_json(profile, "$") {
    Ok(j) => Ok(j.stringify())
    Err(e) => Err(e)
  }
}

///|
/// Serializes an array of `WeightProfile` values to canonical JSON.
pub fn encode_weight_profiles(
  profiles : Array[WeightProfile],
) -> Result[String, CoreError] {
  let out : Array[Json] = []
  for i, p in profiles {
    match weight_profile_to_json(p, "$[\{i}]") {
      Ok(j) => out.push(j)
      Err(e) => return Err(e)
    }
  }
  Ok(Json::array(out).stringify())
}

///|
/// Deserializes a `WeightProfile` from a JSON string.
pub fn decode_weight_profile(raw : String) -> Result[WeightProfile, CoreError] {
  let root = match parse_json_root(raw) {
    Ok(j) => j
    Err(e) => return Err(e)
  }
  weight_profile_from_json(root, "$")
}

// ============================================================================
// 6. ScoreOutcome, EntityScore & IndicatorBreakdown
// ============================================================================

///|
fn indicator_breakdown_to_json(
  bd : IndicatorBreakdown,
  path : String,
) -> Result[Json, CoreError] {
  let obj : Map[String, Json] = Map([])
  obj.set("indicator_id", Json::string(bd.indicator_id))
  match optional_double_to_json(bd.raw_value, "\{path}.raw_value") {
    Ok(v) => obj.set("raw_value", v)
    Err(e) => return Err(e)
  }
  obj.set("observed_year", optional_int_to_json(bd.observed_year))
  match
    optional_double_to_json(bd.normalized_score, "\{path}.normalized_score") {
    Ok(v) => obj.set("normalized_score", v)
    Err(e) => return Err(e)
  }
  match finite_json_number(bd.effective_weight, "\{path}.effective_weight") {
    Ok(v) => obj.set("effective_weight", v)
    Err(e) => return Err(e)
  }
  match finite_json_number(bd.freshness_factor, "\{path}.freshness_factor") {
    Ok(v) => obj.set("freshness_factor", v)
    Err(e) => return Err(e)
  }
  match optional_double_to_json(bd.delta_3y, "\{path}.delta_3y") {
    Ok(v) => obj.set("delta_3y", v)
    Err(e) => return Err(e)
  }
  match optional_double_to_json(bd.delta_5y, "\{path}.delta_5y") {
    Ok(v) => obj.set("delta_5y", v)
    Err(e) => return Err(e)
  }
  obj.set("trend", trend_direction_to_json(bd.trend))
  obj.set(
    "highest_trust_tier",
    match bd.highest_trust_tier {
      None => Json::null()
      Some(t) => trust_tier_to_json(t)
    },
  )
  let proofs_json : Array[Json] = []
  for p in bd.proofs {
    proofs_json.push(verification_ref_to_json(p))
  }
  obj.set("proofs", Json::array(proofs_json))
  Ok(Json::object(obj))
}

///|
fn indicator_breakdown_from_json(
  json : Json,
  path : String,
) -> Result[IndicatorBreakdown, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let indicator_id = match get_required_string(obj, "indicator_id", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let raw_value = match get_optional_double(obj, "raw_value", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let observed_year = match get_optional_int(obj, "observed_year", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let normalized_score = match
    get_optional_double(obj, "normalized_score", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let effective_weight = match
    get_required_double(obj, "effective_weight", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let freshness_factor = match
    get_required_double(obj, "freshness_factor", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let delta_3y = match get_optional_double(obj, "delta_3y", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let delta_5y = match get_optional_double(obj, "delta_5y", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let trend_json = match get_required_field(obj, "trend", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let trend = match trend_direction_from_json(trend_json, "\{path}.trend") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let highest_trust_tier = match obj.get("highest_trust_tier") {
    None | Some(Null) => None
    Some(v) =>
      match trust_tier_from_json(v, "\{path}.highest_trust_tier") {
        Ok(t) => Some(t)
        Err(e) => return Err(e)
      }
  }
  let proofs_json = match get_required_field(obj, "proofs", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let proofs = match verification_refs_from_json(proofs_json, "\{path}.proofs") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  Ok({
    indicator_id,
    raw_value,
    observed_year,
    normalized_score,
    effective_weight,
    freshness_factor,
    delta_3y,
    delta_5y,
    trend,
    highest_trust_tier,
    proofs,
  })
}

///|
fn entity_score_to_json(
  score : EntityScore,
  path : String,
) -> Result[Json, CoreError] {
  let obj : Map[String, Json] = Map([])
  obj.set("entity_id", Json::string(score.entity_id))
  match finite_json_number(score.overall_score, "\{path}.overall_score") {
    Ok(v) => obj.set("overall_score", v)
    Err(e) => return Err(e)
  }
  match double_map_to_json(score.domain_scores, "\{path}.domain_scores") {
    Ok(v) => obj.set("domain_scores", v)
    Err(e) => return Err(e)
  }
  match finite_json_number(score.coverage_ratio, "\{path}.coverage_ratio") {
    Ok(v) => obj.set("coverage_ratio", v)
    Err(e) => return Err(e)
  }
  match finite_json_number(score.freshness_score, "\{path}.freshness_score") {
    Ok(v) => obj.set("freshness_score", v)
    Err(e) => return Err(e)
  }
  obj.set("overall_trend", trend_direction_to_json(score.overall_trend))
  let sorted_breakdowns = score.breakdowns.copy()
  sorted_breakdowns.sort_by(fn(a, b) { a.indicator_id.compare(b.indicator_id) })
  let breakdowns_json : Array[Json] = []
  for i, bd in sorted_breakdowns {
    match indicator_breakdown_to_json(bd, "\{path}.breakdowns[\{i}]") {
      Ok(j) => breakdowns_json.push(j)
      Err(e) => return Err(e)
    }
  }
  obj.set("breakdowns", Json::array(breakdowns_json))
  Ok(Json::object(obj))
}

///|
fn entity_score_from_json(
  json : Json,
  path : String,
) -> Result[EntityScore, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let entity_id = match get_required_string(obj, "entity_id", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let overall_score = match get_required_double(obj, "overall_score", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let domain_scores_json = match
    get_required_field(obj, "domain_scores", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let domain_scores = match
    double_map_from_json(domain_scores_json, "\{path}.domain_scores") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let coverage_ratio = match get_required_double(obj, "coverage_ratio", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let freshness_score = match
    get_required_double(obj, "freshness_score", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let trend_json = match get_required_field(obj, "overall_trend", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let overall_trend = match
    trend_direction_from_json(trend_json, "\{path}.overall_trend") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let breakdowns_json = match get_required_field(obj, "breakdowns", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let breakdowns_arr = match expect_array(breakdowns_json, "\{path}.breakdowns") {
    Ok(a) => a
    Err(e) => return Err(e)
  }
  let breakdowns : Array[IndicatorBreakdown] = []
  for i, item in breakdowns_arr {
    match indicator_breakdown_from_json(item, "\{path}.breakdowns[\{i}]") {
      Ok(bd) => breakdowns.push(bd)
      Err(e) => return Err(e)
    }
  }
  Ok({
    entity_id,
    overall_score,
    domain_scores,
    coverage_ratio,
    freshness_score,
    overall_trend,
    breakdowns,
  })
}

///|
fn score_outcome_to_json(
  outcome : ScoreOutcome,
  path : String,
) -> Result[Json, CoreError] {
  let obj : Map[String, Json] = Map([])
  match outcome {
    Computed(score) => {
      obj.set("type", Json::string("Computed"))
      match entity_score_to_json(score, "\{path}.score") {
        Ok(s) => obj.set("score", s)
        Err(e) => return Err(e)
      }
    }
    InsufficientData(entity_id, reason) => {
      obj.set("type", Json::string("InsufficientData"))
      obj.set("entity_id", Json::string(entity_id))
      match insufficient_reason_to_json(reason, "\{path}.reason") {
        Ok(r) => obj.set("reason", r)
        Err(e) => return Err(e)
      }
    }
  }
  Ok(Json::object(obj))
}

///|
fn score_outcome_from_json(
  json : Json,
  path : String,
) -> Result[ScoreOutcome, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let tag = match get_required_string(obj, "type", path) {
    Ok(t) => t
    Err(e) => return Err(e)
  }
  match tag {
    "Computed" => {
      let score_json = match get_required_field(obj, "score", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      match entity_score_from_json(score_json, "\{path}.score") {
        Ok(s) => Ok(Computed(s))
        Err(e) => Err(e)
      }
    }
    "InsufficientData" => {
      let entity_id = match get_required_string(obj, "entity_id", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      let reason_json = match get_required_field(obj, "reason", path) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      match insufficient_reason_from_json(reason_json, "\{path}.reason") {
        Ok(r) => Ok(InsufficientData(entity_id, r))
        Err(e) => Err(e)
      }
    }
    _ => Err(decode_error("unknown ScoreOutcome type: \{tag}", "\{path}.type"))
  }
}

///|
/// Serializes a `ScoreOutcome` to canonical deterministic JSON.
pub fn encode_score_outcome(
  outcome : ScoreOutcome,
) -> Result[String, CoreError] {
  match score_outcome_to_json(outcome, "$") {
    Ok(j) => Ok(j.stringify())
    Err(e) => Err(e)
  }
}

///|
/// Serializes an array of `ScoreOutcome` values to canonical deterministic JSON.
pub fn encode_score_outcomes(
  outcomes : Array[ScoreOutcome],
) -> Result[String, CoreError] {
  let out : Array[Json] = []
  for i, item in outcomes {
    match score_outcome_to_json(item, "$[\{i}]") {
      Ok(j) => out.push(j)
      Err(e) => return Err(e)
    }
  }
  Ok(Json::array(out).stringify())
}

///|
/// Deserializes a `ScoreOutcome` from a JSON string.
pub fn decode_score_outcome(raw : String) -> Result[ScoreOutcome, CoreError] {
  let root = match parse_json_root(raw) {
    Ok(j) => j
    Err(e) => return Err(e)
  }
  score_outcome_from_json(root, "$")
}

///|
fn entity_score_delta_to_json(
  item : EntityScoreDelta,
  path : String,
) -> Result[Json, CoreError] {
  let obj : Map[String, Json] = Map([])
  obj.set("entity_id", Json::string(item.entity_id))
  obj.set("from_year", Json::number(item.from_year.to_double()))
  obj.set("to_year", Json::number(item.to_year.to_double()))
  match finite_json_number(item.from_score, "\{path}.from_score") {
    Ok(v) => obj.set("from_score", v)
    Err(e) => return Err(e)
  }
  match finite_json_number(item.to_score, "\{path}.to_score") {
    Ok(v) => obj.set("to_score", v)
    Err(e) => return Err(e)
  }
  match finite_json_number(item.delta, "\{path}.delta") {
    Ok(v) => obj.set("delta", v)
    Err(e) => return Err(e)
  }
  match finite_json_number(item.from_coverage, "\{path}.from_coverage") {
    Ok(v) => obj.set("from_coverage", v)
    Err(e) => return Err(e)
  }
  match finite_json_number(item.to_coverage, "\{path}.to_coverage") {
    Ok(v) => obj.set("to_coverage", v)
    Err(e) => return Err(e)
  }
  let dom_keys : Array[String] = []
  item.domain_deltas.each(fn(k, _v) { dom_keys.push(k) })
  dom_keys.sort_by(fn(a, b) { a.compare(b) })
  let dom_obj : Map[String, Json] = Map([])
  for k in dom_keys {
    match item.domain_deltas.get(k) {
      Some(v) =>
        match finite_json_number(v, "\{path}.domain_deltas.\{k}") {
          Ok(jv) => dom_obj.set(k, jv)
          Err(e) => return Err(e)
        }
      None => ()
    }
  }
  obj.set("domain_deltas", Json::object(dom_obj))
  Ok(Json::object(obj))
}

///|
fn score_delta_outcome_to_json(
  outcome : ScoreDeltaOutcome,
  path : String,
) -> Result[Json, CoreError] {
  let obj : Map[String, Json] = Map([])
  match outcome {
    Computed(d) => {
      obj.set("type", Json::string("Computed"))
      match entity_score_delta_to_json(d, "\{path}.delta") {
        Ok(dj) => obj.set("delta", dj)
        Err(e) => return Err(e)
      }
    }
    InsufficientData(entity_id, from_year, to_year, reason) => {
      obj.set("type", Json::string("InsufficientData"))
      obj.set("entity_id", Json::string(entity_id))
      obj.set("from_year", Json::number(from_year.to_double()))
      obj.set("to_year", Json::number(to_year.to_double()))
      match insufficient_reason_to_json(reason, "\{path}.reason") {
        Ok(r) => obj.set("reason", r)
        Err(e) => return Err(e)
      }
    }
  }
  Ok(Json::object(obj))
}

///|
/// Serializes an array of `ScoreDeltaOutcome` values to canonical deterministic JSON.
pub fn encode_score_delta_outcomes(
  outcomes : Array[ScoreDeltaOutcome],
) -> Result[String, CoreError] {
  let out : Array[Json] = []
  for i, item in outcomes {
    match score_delta_outcome_to_json(item, "$[\{i}]") {
      Ok(j) => out.push(j)
      Err(e) => return Err(e)
    }
  }
  Ok(Json::array(out).stringify())
}

// ============================================================================
// 7. SnapshotSummary & CoreError
// ============================================================================

///|
/// Serializes a `SnapshotSummary` to canonical JSON.
pub fn encode_snapshot_summary(
  summary : SnapshotSummary,
) -> Result[String, CoreError] {
  let obj : Map[String, Json] = Map([])
  obj.set("schema_version", Json::string(summary.schema_version))
  obj.set("snapshot_id", Json::string(summary.snapshot_id))
  obj.set("reference_year", Json::number(summary.reference_year.to_double()))
  obj.set("indicator_count", Json::number(summary.indicator_count.to_double()))
  obj.set("entity_count", Json::number(summary.entity_count.to_double()))
  obj.set("claim_count", Json::number(summary.claim_count.to_double()))
  obj.set("world_data_sha256", Json::string(summary.world_data_sha256))
  Ok(Json::object(obj).stringify())
}

///|
/// Deserializes a `SnapshotSummary` from a JSON string.
pub fn decode_snapshot_summary(
  raw : String,
) -> Result[SnapshotSummary, CoreError] {
  let root = match parse_json_root(raw) {
    Ok(j) => j
    Err(e) => return Err(e)
  }
  let obj = match expect_object(root, "$") {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let schema_version = match get_required_string(obj, "schema_version", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let snapshot_id = match get_required_string(obj, "snapshot_id", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let reference_year = match get_required_int(obj, "reference_year", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let indicator_count = match get_required_int(obj, "indicator_count", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let entity_count = match get_required_int(obj, "entity_count", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let claim_count = match get_required_int(obj, "claim_count", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let world_data_sha256 = match
    get_required_string(obj, "world_data_sha256", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  Ok({
    schema_version,
    snapshot_id,
    reference_year,
    indicator_count,
    entity_count,
    claim_count,
    world_data_sha256,
  })
}

///|
/// Infallibly formats a `CoreError` as canonical JSON.
pub fn format_core_error_json(err : CoreError) -> String {
  let obj : Map[String, Json] = Map([])
  obj.set("code", Json::string(err.code))
  obj.set("message", Json::string(err.message))
  obj.set("path", optional_string_to_json(err.path))
  Json::object(obj).stringify()
}

///|
/// Serializes a `CoreError` to canonical JSON.
pub fn encode_core_error(err : CoreError) -> Result[String, CoreError] {
  Ok(format_core_error_json(err))
}

///|
/// Deserializes a `CoreError` from a JSON string.
pub fn decode_core_error(raw : String) -> Result[CoreError, CoreError] {
  let root = match parse_json_root(raw) {
    Ok(j) => j
    Err(e) => return Err(e)
  }
  let obj = match expect_object(root, "$") {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let code = match get_required_string(obj, "code", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let message = match get_required_string(obj, "message", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let path = match get_optional_string(obj, "path", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  Ok({ code, message, path })
}

// ============================================================================
// 8. Manifest
// ============================================================================

///|
fn world_data_artifact_to_json(a : WorldDataArtifact) -> Json {
  let obj : Map[String, Json] = Map([])
  obj.set("path", Json::string(a.path))
  obj.set("sha256", Json::string(a.sha256))
  obj.set("byte_size", Json::number(a.byte_size.to_double()))
  obj.set("entity_count", Json::number(a.entity_count.to_double()))
  obj.set("claim_count", Json::number(a.claim_count.to_double()))
  Json::object(obj)
}

///|
fn world_data_artifact_from_json(
  json : Json,
  path : String,
) -> Result[WorldDataArtifact, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let artifact_path = match get_required_string(obj, "path", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let sha256 = match get_required_string(obj, "sha256", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let byte_size = match get_required_int(obj, "byte_size", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let entity_count = match get_required_int(obj, "entity_count", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let claim_count = match get_required_int(obj, "claim_count", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  Ok({ path: artifact_path, sha256, byte_size, entity_count, claim_count })
}

///|
fn countries_geojson_artifact_to_json(a : CountriesGeoJsonArtifact) -> Json {
  let obj : Map[String, Json] = Map([])
  obj.set("path", Json::string(a.path))
  obj.set("sha256", Json::string(a.sha256))
  obj.set("source", Json::string(a.source))
  Json::object(obj)
}

///|
fn countries_geojson_artifact_from_json(
  json : Json,
  path : String,
) -> Result[CountriesGeoJsonArtifact, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let artifact_path = match get_required_string(obj, "path", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let sha256 = match get_required_string(obj, "sha256", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let source = match get_required_string(obj, "source", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  Ok({ path: artifact_path, sha256, source })
}

///|
fn upstream_source_meta_to_json(src : UpstreamSourceMeta) -> Json {
  let obj : Map[String, Json] = Map([])
  obj.set("id", Json::string(src.id))
  obj.set("endpoint", Json::string(src.endpoint))
  obj.set("fetched_at_utc", Json::string(src.fetched_at_utc))
  obj.set("raw_response_sha256", Json::string(src.raw_response_sha256))
  obj.set("license", Json::string(src.license))
  Json::object(obj)
}

///|
fn upstream_source_meta_from_json(
  json : Json,
  path : String,
) -> Result[UpstreamSourceMeta, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let id = match get_required_string(obj, "id", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let endpoint = match get_required_string(obj, "endpoint", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let fetched_at_utc = match get_required_string(obj, "fetched_at_utc", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let raw_response_sha256 = match
    get_required_string(obj, "raw_response_sha256", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let license = match get_required_string(obj, "license", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  Ok({ id, endpoint, fetched_at_utc, raw_response_sha256, license })
}

///|
fn manifest_anchor_to_json(anchor : ManifestAnchor) -> Json {
  let obj : Map[String, Json] = Map([])
  obj.set("type", Json::string(anchor.anchor_type))
  obj.set("ref", Json::string(anchor.anchor_ref))
  obj.set("anchored_at_utc", Json::string(anchor.anchored_at_utc))
  Json::object(obj)
}

///|
fn manifest_anchor_from_json(
  json : Json,
  path : String,
) -> Result[ManifestAnchor, CoreError] {
  let obj = match expect_object(json, path) {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let anchor_type = match get_required_string(obj, "type", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let anchor_ref = match get_required_string(obj, "ref", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let anchored_at_utc = match
    get_required_string(obj, "anchored_at_utc", path) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  Ok({ anchor_type, anchor_ref, anchored_at_utc })
}

///|
/// Serializes a `Manifest` to canonical JSON.
pub fn encode_manifest(manifest : Manifest) -> Result[String, CoreError] {
  let obj : Map[String, Json] = Map([])
  obj.set("schema_version", Json::string(manifest.schema_version))
  obj.set("snapshot_id", Json::string(manifest.snapshot_id))
  obj.set("pipeline_commit_sha", Json::string(manifest.pipeline_commit_sha))

  let artifacts_obj : Map[String, Json] = Map([])
  artifacts_obj.set(
    "world_data",
    world_data_artifact_to_json(manifest.artifacts.world_data),
  )
  artifacts_obj.set(
    "countries_geojson",
    countries_geojson_artifact_to_json(manifest.artifacts.countries_geojson),
  )
  obj.set("artifacts", Json::object(artifacts_obj))

  let sources_json : Array[Json] = []
  for src in manifest.upstream_sources {
    sources_json.push(upstream_source_meta_to_json(src))
  }
  obj.set("upstream_sources", Json::array(sources_json))

  let anchors_json : Array[Json] = []
  for anchor in manifest.anchors {
    anchors_json.push(manifest_anchor_to_json(anchor))
  }
  obj.set("anchors", Json::array(anchors_json))
  Ok(Json::object(obj).stringify())
}

///|
/// Deserializes a `Manifest` from a JSON string.
pub fn decode_manifest(raw : String) -> Result[Manifest, CoreError] {
  let root = match parse_json_root(raw) {
    Ok(j) => j
    Err(e) => return Err(e)
  }
  let obj = match expect_object(root, "$") {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let schema_version = match get_required_string(obj, "schema_version", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let snapshot_id = match get_required_string(obj, "snapshot_id", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let pipeline_commit_sha = match
    get_required_string(obj, "pipeline_commit_sha", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let artifacts_json = match get_required_field(obj, "artifacts", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let artifacts_obj = match expect_object(artifacts_json, "$.artifacts") {
    Ok(o) => o
    Err(e) => return Err(e)
  }
  let wd_json = match
    get_required_field(artifacts_obj, "world_data", "$.artifacts") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let world_data = match
    world_data_artifact_from_json(wd_json, "$.artifacts.world_data") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let geo_json = match
    get_required_field(artifacts_obj, "countries_geojson", "$.artifacts") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let countries_geojson = match
    countries_geojson_artifact_from_json(
      geo_json,
      "$.artifacts.countries_geojson",
    ) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let sources_json = match get_required_field(obj, "upstream_sources", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let sources_arr = match expect_array(sources_json, "$.upstream_sources") {
    Ok(a) => a
    Err(e) => return Err(e)
  }
  let upstream_sources : Array[UpstreamSourceMeta] = []
  for i, item in sources_arr {
    match upstream_source_meta_from_json(item, "$.upstream_sources[\{i}]") {
      Ok(s) => upstream_sources.push(s)
      Err(e) => return Err(e)
    }
  }
  let anchors_json = match get_required_field(obj, "anchors", "$") {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let anchors_arr = match expect_array(anchors_json, "$.anchors") {
    Ok(a) => a
    Err(e) => return Err(e)
  }
  let anchors : Array[ManifestAnchor] = []
  for i, item in anchors_arr {
    match manifest_anchor_from_json(item, "$.anchors[\{i}]") {
      Ok(a) => anchors.push(a)
      Err(e) => return Err(e)
    }
  }
  Ok({
    schema_version,
    snapshot_id,
    pipeline_commit_sha,
    artifacts: { world_data, countries_geojson },
    upstream_sources,
    anchors,
  })
}
