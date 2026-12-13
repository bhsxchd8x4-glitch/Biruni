import type * as MoonBit from "./moonbit.d.ts";

export function get_presets(): MoonBit.String;

export function compute_entity_detail(entity_id: MoonBit.String,
                                      profile_json: MoonBit.String): MoonBit.String;

export function compute_map_scores(profile_json: MoonBit.String): MoonBit.String;

export function compute_all_scores(profile_json: MoonBit.String): MoonBit.String;

export function load_snapshot(snapshot_json: MoonBit.String,
                              manifest_json: MoonBit.String): MoonBit.String;
