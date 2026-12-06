// Biruni — Bridge & Manifest Types (MoonBit 1.0 RC1)
// Matches data/manifest.example.json and docs/architecture.md Wasm bridge contract.

///|
#derive(Eq, Debug)
pub(all) struct WorldDataArtifact {
  path : String
  sha256 : String
  byte_size : Int
  entity_count : Int
  claim_count : Int
}

///|
#derive(Eq, Debug)
pub(all) struct CountriesGeoJsonArtifact {
  path : String
  sha256 : String
  source : String
}

///|
#derive(Eq, Debug)
pub(all) struct ManifestArtifacts {
  world_data : WorldDataArtifact
  countries_geojson : CountriesGeoJsonArtifact
}

///|
#derive(Eq, Debug)
pub(all) struct UpstreamSourceMeta {
  id : String
  endpoint : String
  fetched_at_utc : String
  raw_response_sha256 : String
  license : String
}

///|
/// Snapshot anchoring metadata.
/// JSON wire keys: "type" (`anchor_type`), "ref" (`anchor_ref`), "anchored_at_utc".
#derive(Eq, Debug)
pub(all) struct ManifestAnchor {
  anchor_type : String
  anchor_ref : String
  anchored_at_utc : String
}

///|
#derive(Eq, Debug)
pub(all) struct Manifest {
  schema_version : String
  snapshot_id : String
  pipeline_commit_sha : String
  artifacts : ManifestArtifacts
  upstream_sources : Array[UpstreamSourceMeta]
  anchors : Array[ManifestAnchor]
}

///|
#derive(Eq, Debug)
pub(all) struct SnapshotSummary {
  schema_version : String
  snapshot_id : String
  reference_year : Int
  indicator_count : Int
  entity_count : Int
  claim_count : Int
  world_data_sha256 : String
}

///|
#derive(Eq, Debug)
pub(all) struct CoreError {
  code : String
  message : String
  path : String?
}
