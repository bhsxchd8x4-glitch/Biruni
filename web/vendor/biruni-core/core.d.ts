import type * as MoonBit from "./moonbit.d.ts";

export function compute_map_deltas(profile_json: MoonBit.String,
                                   from_year: MoonBit.Int,
                                   to_year: MoonBit.Int): MoonBit.String;

export function compute_entity_detail_for_year(entity_id: MoonBit.String,
                                               profile_json: MoonBit.String,
                                               as_of_year: MoonBit.Int): MoonBit.String;

export function compute_map_scores_for_year(profile_json: MoonBit.String,
                                            as_of_year: MoonBit.Int): MoonBit.String;

export function get_available_years(): MoonBit.String;

export function get_presets(): MoonBit.String;

export function compute_entity_detail(entity_id: MoonBit.String,
                                      profile_json: MoonBit.String): MoonBit.String;

export function compute_map_scores(profile_json: MoonBit.String): MoonBit.String;

export function compute_all_scores(profile_json: MoonBit.String): MoonBit.String;

export function load_snapshot(snapshot_json: MoonBit.String,
                              manifest_json: MoonBit.String): MoonBit.String;
