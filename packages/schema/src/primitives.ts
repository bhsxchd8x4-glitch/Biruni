import { z } from "zod";

/** 64-character lowercase hexadecimal SHA-256 digest. */
export const Sha256HexSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/, "Expected 64-character lowercase hexadecimal SHA-256 hash");

/** 40-character lowercase hexadecimal Git commit SHA. */
export const GitSha40Schema = z
  .string()
  .regex(/^[a-f0-9]{40}$/, "Expected 40-character lowercase hexadecimal Git commit SHA");

/** Non-empty hexadecimal string (e.g., cryptographic signatures, nullifier hashes). */
export const NonEmptyHexStringSchema = z
  .string()
  .regex(/^[a-fA-F0-9]+$/, "Expected non-empty hexadecimal string");

/** Finite IEEE-754 number (rejects NaN, +Infinity, -Infinity). */
export const FiniteNumberSchema = z.number().finite();

/** ISO-8601 UTC timestamp string (e.g., "2026-12-06T00:00:00Z"). */
export const IsoUtcTimestampSchema = z.string().datetime();

/** Non-empty UTF-8 string. */
export const NonEmptyStringSchema = z.string().min(1);

/** Strict HTTP(S) URL (blocks javascript:, data:, file: schemes). */
export const HttpUrlSchema = z
  .string()
  .url()
  .refine((val) => {
    try {
      const protocol = new URL(val).protocol;
      return protocol === "https:" || protocol === "http:";
    } catch {
      return false;
    }
  }, "Expected an http:// or https:// URL");

export type Sha256Hex = z.infer<typeof Sha256HexSchema>;
export type GitSha40 = z.infer<typeof GitSha40Schema>;
export type IsoUtcTimestamp = z.infer<typeof IsoUtcTimestampSchema>;
