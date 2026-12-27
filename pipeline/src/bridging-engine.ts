import { createHash } from "node:crypto";
import {
  BridgingClaimsBundleSchema,
  ZkAttestationBundleSchema,
  buildCanonicalNullifierDomain,
  type BridgingClaimRecord,
  type BridgingClaimsBundle,
  type BridgingConsensusStatus,
  type BridgingFactorBreakdown,
  type BridgingVoteDirection,
  type BridgingVoteInput,
  type Manifest,
  type MediaContextSnapshot,
  type ZkAttestationBundle,
  type ZkAttestationRecord,
  type ZkNullifierScope,
  type ZkVerificationMode,
} from "@biruni/schema";

export interface BridgingClaimSeed {
  claim_id: string;
  entity_id: string;
  outlet_id: string;
  article_title: string;
  claim_summary: string;
  article_url: string;
  primary_evidence_url: string;
  published_date: string;
  verification_mode: ZkVerificationMode;
}

export interface BridgingSolveResult {
  globalIntercept: number;
  voterFactors: Map<string, number>;
  claimFactors: Map<string, BridgingFactorBreakdown>;
  claimStatuses: Map<string, BridgingConsensusStatus>;
  claimNullifierRoots: Map<string, string>;
  rejectedDuplicateNullifiers: number;
  rejectedDuplicateVoterClaims: number;
}

const MIN_VOTES_FOR_CONSENSUS = 6;
const MIN_CAMP_SUPPORT = 2;
const INTERCEPT_THRESHOLD = 0.35;
const MAX_POLARIZATION_FOR_CONSENSUS = 0.55;

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function getAt(arr: Float64Array, index: number): number {
  return arr[index] ?? 0;
}

function addAt(arr: Float64Array, index: number, delta: number): void {
  arr[index] = (arr[index] ?? 0) + delta;
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

/**
 * Derives a deterministic per-claim nullifier hash matching the Midnight Compact
 * domain separation pattern (`biruni:midnight:nullifier:v1:<scope>:<targetId>`).
 */
export function deriveDeterministicNullifier(
  scope: ZkNullifierScope,
  targetId: string,
  voterSecretMaterial: string,
): string {
  const domain = buildCanonicalNullifierDomain(scope, targetId);
  return sha256Hex(`${domain}::${voterSecretMaterial}`);
}

export function computeNullifierMerkleRoot(nullifiers: readonly string[]): string {
  const sorted = [...nullifiers].sort();
  return sha256Hex(`biruni:nullifier-root:v1:${sorted.join(",")}`);
}

/**
 * Deterministic Bridging Matrix-Factorization solver (`biruni-bridging-mf-v1`).
 *
 * Minimizes:
 *   sum (mu + i_u + i_n + f_u * f_n - r_{u,n})^2
 *   + lambda_i * (i_u^2 + i_n^2) + lambda_f * (f_u^2 + f_n^2)
 *
 * Uses stronger regularization on intercepts (lambda_i = 0.15) than on latent
 * viewpoint factors (lambda_f = 0.03) so partisan polarization is explained by
 * f_u * f_n first, ensuring only genuine cross-camp agreement elevates i_n.
 */
export function solveBridgingConsensus(
  rawVotes: readonly BridgingVoteInput[],
): BridgingSolveResult {
  // 1. Deterministic deduplication by (claim_id, nullifier_hash) and (claim_id, voter_handle)
  const seenNullifiers = new Set<string>();
  const seenVoterClaims = new Set<string>();
  const cleanVotes: BridgingVoteInput[] = [];
  let rejectedDuplicateNullifiers = 0;
  let rejectedDuplicateVoterClaims = 0;

  for (const vote of rawVotes) {
    const nullKey = `${vote.claim_id}::${vote.nullifier_hash}`;
    if (seenNullifiers.has(nullKey)) {
      rejectedDuplicateNullifiers++;
      continue;
    }
    const vcKey = `${vote.claim_id}::${vote.voter_handle}`;
    if (seenVoterClaims.has(vcKey)) {
      rejectedDuplicateVoterClaims++;
      continue;
    }
    seenNullifiers.add(nullKey);
    seenVoterClaims.add(vcKey);
    cleanVotes.push(vote);
  }

  const voters = [...new Set(cleanVotes.map((v) => v.voter_handle))].sort();
  const claims = [...new Set(cleanVotes.map((v) => v.claim_id))].sort();
  const voterIdx = new Map(voters.map((v, idx) => [v, idx]));
  const claimIdx = new Map(claims.map((c, idx) => [c, idx]));

  const numVoters = voters.length;
  const numClaims = claims.length;

  const obs = cleanVotes.map((v) => ({
    u: voterIdx.get(v.voter_handle)!,
    n: claimIdx.get(v.claim_id)!,
    r: v.direction === "helpful" ? 1 : -1,
    nullifier: v.nullifier_hash,
    direction: v.direction,
  }));

  // 2. Deterministic spectral-inspired initialization for voter factors f_u
  //    using power iteration on centered voter-voter agreement matrix.
  const fU = new Float64Array(numVoters);
  const fN = new Float64Array(numClaims);
  const iU = new Float64Array(numVoters);
  const iN = new Float64Array(numClaims);

  if (numVoters > 0 && numClaims > 0) {
    const claimMean = new Float64Array(numClaims);
    const claimCount = new Float64Array(numClaims);
    for (const o of obs) {
      addAt(claimMean, o.n, o.r);
      addAt(claimCount, o.n, 1);
    }
    for (let n = 0; n < numClaims; n++) {
      const cnt = getAt(claimCount, n);
      if (cnt > 0) claimMean[n] = getAt(claimMean, n) / cnt;
    }

    // Deterministic non-zero seed vector for power iteration
    for (let u = 0; u < numVoters; u++) {
      fU[u] = (u % 2 === 0 ? 1 : -1) * (0.5 + ((u * 7) % 11) * 0.05);
    }

    for (let iter = 0; iter < 25; iter++) {
      const nextFN = new Float64Array(numClaims);
      const nextFU = new Float64Array(numVoters);

      for (const o of obs) {
        addAt(nextFN, o.n, (o.r - getAt(claimMean, o.n)) * getAt(fU, o.u));
      }
      for (const o of obs) {
        addAt(nextFU, o.u, (o.r - getAt(claimMean, o.n)) * getAt(nextFN, o.n));
      }

      let norm = 0;
      for (let u = 0; u < numVoters; u++) {
        const val = getAt(nextFU, u);
        norm += val * val;
      }
      norm = Math.sqrt(norm);
      if (norm > 1e-12) {
        for (let u = 0; u < numVoters; u++) {
          fU[u] = (getAt(nextFU, u) / norm) * Math.sqrt(numVoters);
        }
      } else {
        break;
      }
    }

    // Initialize fN from fU
    for (let n = 0; n < numClaims; n++) {
      let num = 0;
      let den = 0.2;
      for (const o of obs) {
        if (o.n === n) {
          const fuVal = getAt(fU, o.u);
          num += (o.r - getAt(claimMean, n)) * fuVal;
          den += fuVal * fuVal;
        }
      }
      fN[n] = num / den;
    }
  }

  // 3. Regularized batch gradient descent (deterministic, fixed schedule)
  let mu = obs.length > 0 ? obs.reduce((acc, o) => acc + o.r, 0) / obs.length : 0;
  const lambdaI = 0.15;
  const lambdaF = 0.03;
  const lr = 0.02;
  const epochs = 450;

  for (let epoch = 0; epoch < epochs; epoch++) {
    let gMu = 0;
    const gIU = new Float64Array(numVoters);
    const gIN = new Float64Array(numClaims);
    const gFU = new Float64Array(numVoters);
    const gFN = new Float64Array(numClaims);

    for (const o of obs) {
      const fuVal = getAt(fU, o.u);
      const fnVal = getAt(fN, o.n);
      const pred = mu + getAt(iU, o.u) + getAt(iN, o.n) + fuVal * fnVal;
      const err = pred - o.r;
      gMu += err;
      addAt(gIU, o.u, err);
      addAt(gIN, o.n, err);
      addAt(gFU, o.u, err * fnVal);
      addAt(gFN, o.n, err * fuVal);
    }

    const scale = obs.length > 0 ? 1 / Math.max(1, Math.sqrt(obs.length)) : 0;
    mu -= lr * (gMu * scale + lambdaI * mu);

    for (let u = 0; u < numVoters; u++) {
      iU[u] = getAt(iU, u) - lr * (getAt(gIU, u) * scale + lambdaI * getAt(iU, u));
      fU[u] = getAt(fU, u) - lr * (getAt(gFU, u) * scale + lambdaF * getAt(fU, u));
    }
    for (let n = 0; n < numClaims; n++) {
      iN[n] = getAt(iN, n) - lr * (getAt(gIN, n) * scale + lambdaI * getAt(iN, n));
      fN[n] = getAt(fN, n) - lr * (getAt(gFN, n) * scale + lambdaF * getAt(fN, n));
    }
  }

  // 4. Canonical sign orientation (first voter with |fU| > 0.05 has fU < 0 -> Camp A)
  let flipSign = 1;
  for (let u = 0; u < numVoters; u++) {
    const fuVal = getAt(fU, u);
    if (Math.abs(fuVal) > 0.05) {
      flipSign = fuVal > 0 ? -1 : 1;
      break;
    }
  }
  if (flipSign === -1) {
    for (let u = 0; u < numVoters; u++) fU[u] = -getAt(fU, u);
    for (let n = 0; n < numClaims; n++) fN[n] = -getAt(fN, n);
  }

  const voterFactors = new Map<string, number>();
  for (let u = 0; u < numVoters; u++) {
    voterFactors.set(voters[u]!, round4(getAt(fU, u)));
  }

  const claimFactors = new Map<string, BridgingFactorBreakdown>();
  const claimStatuses = new Map<string, BridgingConsensusStatus>();
  const claimNullifierRoots = new Map<string, string>();

  for (let n = 0; n < numClaims; n++) {
    const claimId = claims[n]!;
    const claimObs = obs.filter((o) => o.n === n);
    let campAHelpful = 0;
    let campADisputed = 0;
    let campBHelpful = 0;
    let campBDisputed = 0;

    for (const o of claimObs) {
      const isCampA = getAt(fU, o.u) < 0;
      if (isCampA) {
        if (o.direction === "helpful") campAHelpful++;
        else campADisputed++;
      } else {
        if (o.direction === "helpful") campBHelpful++;
        else campBDisputed++;
      }
    }

    // Expected score for a viewpoint-neutral observer (f_u = 0, i_u = 0): mu + i_n
    const commonGround = round4(mu + getAt(iN, n));
    const polarization = round4(getAt(fN, n));
    const uniqueCount = claimObs.length;

    let status: BridgingConsensusStatus;
    if (uniqueCount < MIN_VOTES_FOR_CONSENSUS) {
      status = "insufficient_votes";
    } else if (
      commonGround >= INTERCEPT_THRESHOLD &&
      Math.abs(polarization) <= MAX_POLARIZATION_FOR_CONSENSUS &&
      campAHelpful >= MIN_CAMP_SUPPORT &&
      campBHelpful >= MIN_CAMP_SUPPORT
    ) {
      status = "bridging_consensus_helpful";
    } else if (
      commonGround <= -INTERCEPT_THRESHOLD &&
      Math.abs(polarization) <= MAX_POLARIZATION_FOR_CONSENSUS &&
      campADisputed >= MIN_CAMP_SUPPORT &&
      campBDisputed >= MIN_CAMP_SUPPORT
    ) {
      status = "bridging_consensus_disputed";
    } else {
      status = "polarized_no_consensus";
    }

    claimFactors.set(claimId, {
      common_ground_intercept: commonGround,
      polarization_factor: polarization,
      global_intercept: round4(mu),
      camp_a_helpful: campAHelpful,
      camp_a_disputed: campADisputed,
      camp_b_helpful: campBHelpful,
      camp_b_disputed: campBDisputed,
      unique_nullifier_count: uniqueCount,
    });
    claimStatuses.set(claimId, status);
    claimNullifierRoots.set(
      claimId,
      computeNullifierMerkleRoot(claimObs.map((o) => o.nullifier)),
    );
  }

  return {
    globalIntercept: round4(mu),
    voterFactors,
    claimFactors,
    claimStatuses,
    claimNullifierRoots,
    rejectedDuplicateNullifiers,
    rejectedDuplicateVoterClaims,
  };
}

/**
 * Curated reference bridging claims linked strictly to audited outlets in `data/media_context.json`.
 * All records carry `verification_mode: "reference_simulation"` until live Midnight indexer data arrives.
 */
export const REFERENCE_BRIDGING_SEEDS: readonly BridgingClaimSeed[] = [
  {
    claim_id: "claim-deu-renewables-2024",
    entity_id: "DEU",
    outlet_id: "deu.tagesschau",
    article_title: "Renewable share in German electricity mix surpasses 55%",
    claim_summary:
      "Primary Bundesnetzagentur / SMARD grid telemetry confirms renewable generation exceeded 55% of public net electricity load in 2024.",
    article_url: "https://www.tagesschau.de/wirtschaft/energie",
    primary_evidence_url: "https://www.smard.de/en",
    published_date: "2025-01-04",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-deu-housing-subsidy-debate",
    entity_id: "DEU",
    outlet_id: "deu.taz",
    article_title: "Rent-cap extension impact on urban construction starts",
    claim_summary:
      "Debated attribution of declining building permits between interest-rate shifts and municipal rent regulations.",
    article_url: "https://taz.de/Wohnen/!t5008568/",
    primary_evidence_url: "https://www.destatis.de/EN/Themes/Economic-Sectors-Enterprises/Construction/_node.html",
    published_date: "2025-02-11",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-deu-lobby-disclosure-audit",
    entity_id: "DEU",
    outlet_id: "deu.correctiv",
    article_title: "Bundestag Lobbyregister transparency amendments take effect",
    claim_summary:
      "Statutory amendments require disclosure of legislative footprint and client funding ranges in the public Bundestag register.",
    article_url: "https://correctiv.org/en/",
    primary_evidence_url: "https://www.lobbyregister.bundestag.de/startseite",
    published_date: "2024-11-18",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-fra-nuclear-grid-exports",
    entity_id: "FRA",
    outlet_id: "fra.lemonde",
    article_title: "France records highest net electricity exports in 20 years",
    claim_summary:
      "RTE annual electricity report documents 89 TWh net export balance driven by nuclear fleet availability and hydro output.",
    article_url: "https://www.lemonde.fr/energies/",
    primary_evidence_url: "https://www.rte-france.com/en/home",
    published_date: "2025-01-22",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-gbr-nhs-waiting-list-trend",
    entity_id: "GBR",
    outlet_id: "gbr.bbc",
    article_title: "NHS England elective waiting list monthly trajectory",
    claim_summary:
      "NHS England RTT primary release verifies modest year-on-year reduction in total incomplete pathways while 18-week targets remain unmet.",
    article_url: "https://www.bbc.com/news/health",
    primary_evidence_url: "https://www.england.nhs.uk/statistics/statistical-work-areas/rtt-waiting-times/",
    published_date: "2025-02-13",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-usa-cpi-shelter-component",
    entity_id: "USA",
    outlet_id: "usa.ap",
    article_title: "Shelter index drives over half of monthly US CPI increase",
    claim_summary:
      "U.S. Bureau of Labor Statistics CPI table confirms shelter index contribution accounted for the largest share of core CPI movement.",
    article_url: "https://apnews.com/hub/inflation",
    primary_evidence_url: "https://www.bls.gov/cpi/",
    published_date: "2025-02-12",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-usa-tariff-growth-debate",
    entity_id: "USA",
    outlet_id: "usa.propublica",
    article_title: "Projected manufacturing impact of broad import tariff proposals",
    claim_summary:
      "Economists remain split on whether domestic reshoring gains offset near-term consumer price increases across trade-exposed sectors.",
    article_url: "https://www.propublica.org/topics/economy",
    primary_evidence_url: "https://www.cbo.gov/topics/economy",
    published_date: "2025-02-08",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-gbr-unadjusted-gdp-headline",
    entity_id: "GBR",
    outlet_id: "gbr.guardian",
    article_title: "Headline nominal GDP comparison omits inflation and population adjustment",
    claim_summary:
      "ONS primary tables show real per-capita GDP growth diverged substantially from the unadjusted nominal headline figure.",
    article_url: "https://www.theguardian.com/business/economics",
    primary_evidence_url: "https://www.ons.gov.uk/economy/grossdomesticproductgdp",
    published_date: "2025-01-29",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-aut-hydro-solar-share-2024",
    entity_id: "AUT",
    outlet_id: "aut.orf",
    article_title: "Austria's renewable electricity balance reaches record high on hydro and PV",
    claim_summary:
      "E-Control official electricity statistics confirm hydropower and rooftop solar pushed domestic renewable output past 85% of net demand.",
    article_url: "https://orf.at/",
    primary_evidence_url: "https://www.e-control.at/statistik/e-statistik",
    published_date: "2025-01-16",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-che-netzero-referendum-spending",
    entity_id: "CHE",
    outlet_id: "che.srf",
    article_title: "Swiss Climate Act heating-replacement subsidy uptake exceeds first-year forecast",
    claim_summary:
      "FOEN/BFE federal monitoring confirms cantonal heat-pump replacement applications outpaced initial 2025 budget projections.",
    article_url: "https://www.srf.ch/news/schweiz",
    primary_evidence_url: "https://www.bafu.admin.ch/bafu/en/home/topics/climate.html",
    published_date: "2025-02-05",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-nor-ev-registration-share-2024",
    entity_id: "NOR",
    outlet_id: "nor.nrk",
    article_title: "Battery-electric vehicles surpass 88% of new passenger car registrations in Norway",
    claim_summary:
      "Statistics Norway (SSB) and OFV vehicle registry data confirm zero-emission cars accounted for 88.9% of new registrations in 2024.",
    article_url: "https://www.nrk.no/klima/",
    primary_evidence_url: "https://www.ssb.no/en/transport-og-reiseliv/landtransport/statistikk/bilparken",
    published_date: "2025-01-03",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-esp-renewable-grid-record-2024",
    entity_id: "ESP",
    outlet_id: "esp.rtve",
    article_title: "Renewables generate 56.8% of Spain's electricity in 2024",
    claim_summary:
      "Red Eléctrica (REE) primary grid ledger verifies wind and solar led Spain to its highest annual renewable electricity share on record.",
    article_url: "https://www.rtve.es/noticias/",
    primary_evidence_url: "https://www.ree.es/en/datos/generacion/estructura-generacion",
    published_date: "2025-01-10",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-esp-public-procurement-transparency",
    entity_id: "ESP",
    outlet_id: "esp.civio",
    article_title: "Emergency contract exemptions persist in municipal procurement filings",
    claim_summary:
      "Civio audit of BOE procurement records documents ongoing reliance on negotiated no-bid procedures across selected regional tenders.",
    article_url: "https://civio.es/",
    primary_evidence_url: "https://www.boe.es/",
    published_date: "2025-01-27",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-bra-amazon-prodes-2024",
    entity_id: "BRA",
    outlet_id: "bra.agencia-publica",
    article_title: "INPE satellite data confirms 30.6% drop in Amazon deforestation in 2024",
    claim_summary:
      "INPE PRODES primary satellite series verifies a nine-year low in Amazon forest loss, while Cerrado biome clearing remained elevated.",
    article_url: "https://apublica.org/",
    primary_evidence_url: "https://www.gov.br/inpe/pt-br",
    published_date: "2024-11-08",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-tur-cpi-methodology-debate",
    entity_id: "TUR",
    outlet_id: "tur.teyit",
    article_title: "Why official TurkStat CPI and independent inflation baskets diverge",
    claim_summary:
      "Teyit primary breakdown explains basket-weight differences between TurkStat official CPI tables and independent academic price indices.",
    article_url: "https://teyit.org/en/",
    primary_evidence_url: "https://data.tuik.gov.tr/",
    published_date: "2025-02-04",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-jpn-wage-inflation-gap-2024",
    entity_id: "JPN",
    outlet_id: "jpn.nhk",
    article_title: "Nominal wage increases lag core inflation in annual Japanese labor survey",
    claim_summary:
      "Ministry of Health, Labour and Welfare monthly labour statistics show nominal base-pay gains rose at a 30-year high while real wages stayed near flat.",
    article_url: "https://www3.nhk.or.jp/nhkworld/en/news/",
    primary_evidence_url: "https://www.stat.go.jp/english/",
    published_date: "2025-02-06",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-can-housing-starts-population-debate",
    entity_id: "CAN",
    outlet_id: "can.cbc",
    article_title: "Competing drivers of Canada's urban rental affordability squeeze",
    claim_summary:
      "Policy analysts debate the relative weight of zoning constraints, financing rates, and temporary-resident inflows in CMHC housing data.",
    article_url: "https://www.cbc.ca/news",
    primary_evidence_url: "https://www.statcan.gc.ca/en/start",
    published_date: "2025-01-21",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-aus-rooftop-solar-negative-prices",
    entity_id: "AUS",
    outlet_id: "aus.abc",
    article_title: "Midday rooftop solar output drives record negative wholesale price intervals",
    claim_summary:
      "AEMO Quarterly Energy Dynamics report verifies a surge in zero or negative midday wholesale electricity intervals across the NEM.",
    article_url: "https://www.abc.net.au/news",
    primary_evidence_url: "https://aemo.com.au/",
    published_date: "2025-01-30",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-ind-solar-capacity-milestone-2024",
    entity_id: "IND",
    outlet_id: "ind.altnews",
    article_title: "India crosses 90 GW installed solar capacity as grid storage tenders expand",
    claim_summary:
      "Central Electricity Authority (CEA) monthly installed-capacity registry confirms utility and rooftop solar passed 90 GW in late 2024.",
    article_url: "https://www.altnews.in/",
    primary_evidence_url: "https://cea.nic.in/",
    published_date: "2025-01-14",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-idn-nickel-captive-coal-debate",
    entity_id: "IDN",
    outlet_id: "idn.tempo",
    article_title: "Industrial nickel smelters drive debate over captive coal exemptions in JETP",
    claim_summary:
      "Analysts debate whether off-grid captive coal power for battery-mineral processing undermines Indonesia's grid-focused peaking target.",
    article_url: "https://en.tempo.co/",
    primary_evidence_url: "https://www.iea.org/countries/indonesia",
    published_date: "2025-01-19",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-ken-geothermal-grid-share-2024",
    entity_id: "KEN",
    outlet_id: "ken.nation",
    article_title: "Geothermal and hydro generate over 85% of Kenya's grid electricity",
    claim_summary:
      "EPRA energy-sector statistics verify Rift Valley geothermal plants supplied the single largest share of Kenya's national power mix.",
    article_url: "https://nation.africa/kenya",
    primary_evidence_url: "https://www.epra.go.ke/",
    published_date: "2025-01-24",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-zaf-loadshedding-solar-drop-2024",
    entity_id: "ZAF",
    outlet_id: "zaf.dailymaverick",
    article_title: "Private rooftop solar and plant maintenance cut South Africa load-shedding hours sharply",
    claim_summary:
      "Eskom system adequacy updates and CSIR power-sector statistics confirm more than 250 consecutive days without rotational load-shedding in 2024.",
    article_url: "https://www.dailymaverick.co.za/",
    primary_evidence_url: "https://www.eskom.co.za/",
    published_date: "2025-01-11",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-nga-fuel-subsidy-cpi-2024",
    entity_id: "NGA",
    outlet_id: "nga.premiumtimes",
    article_title: "Transport and food prices lead Nigeria's CPI surge after petrol subsidy removal",
    claim_summary:
      "National Bureau of Statistics (NBS) CPI tables verify transport and food sub-indices drove headline inflation above 30% in 2024.",
    article_url: "https://www.premiumtimesng.com/",
    primary_evidence_url: "https://nigerianstat.gov.ng/",
    published_date: "2025-01-17",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-gha-public-debt-audit-2024",
    entity_id: "GHA",
    outlet_id: "gha.fourth-estate",
    article_title: "Auditor-General flags recurring procurement irregularities across public agencies",
    claim_summary:
      "Ghana Audit Service statutory report to Parliament documents multi-year contract compliance gaps in state-owned enterprises.",
    article_url: "https://thefourthestategh.com/",
    primary_evidence_url: "https://audit.gov.gh/",
    published_date: "2025-01-23",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-sen-solar-wind-capacity-2024",
    entity_id: "SEN",
    outlet_id: "sen.africacheck-fr",
    article_title: "Fact-check confirms renewables reached roughly 30% of Senegal's installed power capacity",
    claim_summary:
      "IRENA and Senelec capacity ledgers verify combined solar and wind additions pushed renewable capacity near 30%, distinct from total energy use.",
    article_url: "https://africacheck.org/fr",
    primary_evidence_url: "https://www.irena.org/Data",
    published_date: "2025-01-20",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-tun-water-stress-reservoirs-2024",
    entity_id: "TUN",
    outlet_id: "tun.inkyfada",
    article_title: "National dam storage levels fall below 30% amid multi-year drought",
    claim_summary:
      "ONAGRI daily hydraulic bulletins confirm reservoir fill rates dropped to historic lows across northern Tunisia in 2024.",
    article_url: "https://inkyfada.com/en/",
    primary_evidence_url: "https://www.worldbank.org/en/country/tunisia",
    published_date: "2025-01-15",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-chl-copper-lithium-royalty-2024",
    entity_id: "CHL",
    outlet_id: "chl.ciper",
    article_title: "New mining royalty revenues begin flowing to Chilean regional development funds",
    claim_summary:
      "Chilean Treasury (Dipres) budget execution records verify initial regional transfers enacted under Law 21.591.",
    article_url: "https://www.ciperchile.cl/",
    primary_evidence_url: "https://www.dipres.gob.cl/",
    published_date: "2025-01-28",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-col-deforestation-shift-2024",
    entity_id: "COL",
    outlet_id: "col.lasillavacia",
    article_title: "IDEAM verifies historic 36% drop in Colombia's 2023 deforestation alongside 2024 rebound warnings",
    claim_summary:
      "IDEAM official forest monitoring confirms a 23-year low in 2023 clearing while early-warning alerts showed renewed dry-season pressure in 2024.",
    article_url: "https://www.lasillavacia.com/detector-de-mentiras/",
    primary_evidence_url: "https://www.ideam.gov.co/",
    published_date: "2025-01-26",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-arg-monthly-cpi-deceleration-2024",
    entity_id: "ARG",
    outlet_id: "arg.chequeado",
    article_title: "INDEC confirms monthly CPI fell from 25.5% to under 3% over twelve months",
    claim_summary:
      "INDEC monthly CPI series corroborates sharp disinflation through 2024 while annual cumulative inflation remained above 100%.",
    article_url: "https://chequeado.com/",
    primary_evidence_url: "https://www.indec.gob.ar/",
    published_date: "2025-01-18",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-ury-clean-grid-2024",
    entity_id: "URY",
    outlet_id: "ury.ladiaria",
    article_title: "Renewables supplied roughly 98% of Uruguay's electricity in 2024",
    claim_summary:
      "ADME and MIEM annual grid statistics confirm hydro, wind, biomass, and solar nearly eliminated thermal power generation in 2024.",
    article_url: "https://ladiaria.com.uy/verifica/",
    primary_evidence_url: "https://www.gub.uy/ministerio-industria-energia-mineria/",
    published_date: "2025-01-22",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-cri-ev-import-share-2024",
    entity_id: "CRI",
    outlet_id: "cri.doblecheck",
    article_title: "Electric vehicles surpass 12% of new passenger car imports in Costa Rica",
    claim_summary:
      "Ministry of Finance customs import registries confirm Costa Rica leads Latin America in per-capita EV adoption share.",
    article_url: "https://doblecheck.cr/",
    primary_evidence_url: "https://www.oecd.org/en/countries/costa-rica.html",
    published_date: "2025-01-12",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-per-amazon-forest-loss-2024",
    entity_id: "PER",
    outlet_id: "per.ojopublico",
    article_title: "Satellite monitoring tracks persistent forest clearing in Madre de Dios and Ucayali",
    claim_summary:
      "MINAM Geobosques satellite alerts corroborate localized mining and road-corridor forest loss despite national climate pledges.",
    article_url: "https://ojo-publico.com/",
    primary_evidence_url: "https://www.oecd.org/en/countries/peru.html",
    published_date: "2025-01-25",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-mex-minimum-wage-poverty-2024",
    entity_id: "MEX",
    outlet_id: "mex.animalpolitico",
    article_title: "CONEVAL records 5.1 million drop in multidimensional poverty between 2018 and 2022",
    claim_summary:
      "CONEVAL primary household surveys confirm income-poverty gains alongside rising gaps in public healthcare access.",
    article_url: "https://animalpolitico.com/verificacion-de-hechos",
    primary_evidence_url: "https://www.coneval.org.mx/",
    published_date: "2025-01-19",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-phl-coal-grid-share-2024",
    entity_id: "PHL",
    outlet_id: "phl.verafiles",
    article_title: "Coal still supplies over 60% of Philippine power despite new renewable auctions",
    claim_summary:
      "Department of Energy power-generation statistics confirm coal remains the dominant electricity source while solar/wind capacity ramps up.",
    article_url: "https://verafiles.org/",
    primary_evidence_url: "https://www.doe.gov.ph/",
    published_date: "2025-01-21",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-kor-fertility-demographics-2024",
    entity_id: "KOR",
    outlet_id: "kor.kbs",
    article_title: "Statistics Korea confirms modest 2024 birth rebound after record-low 0.72 fertility rate",
    claim_summary:
      "KOSTAT vital statistics confirm annual births edged up slightly in 2024 while total fertility remains the lowest in the OECD.",
    article_url: "https://world.kbs.co.kr/service/index.htm?lang=e",
    primary_evidence_url: "https://kostat.go.kr/ansk/",
    published_date: "2025-02-01",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-dnk-agriculture-carbon-tax-2024",
    entity_id: "DNK",
    outlet_id: "dnk.dr",
    article_title: "Denmark enacts world's first statutory carbon tax on livestock emissions",
    claim_summary:
      "Folketinget Green Tripartite legislation introduces a phased per-tonne CO2e levy on agricultural emissions starting in 2030.",
    article_url: "https://www.dr.dk/nyheder",
    primary_evidence_url: "https://klimaraadet.dk/en",
    published_date: "2024-11-19",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-fin-forest-sink-shift-2024",
    entity_id: "FIN",
    outlet_id: "fin.yle",
    article_title: "Statistics Finland confirms land-use sector turned into net emissions source",
    claim_summary:
      "Official national greenhouse gas inventory shows higher logging and slower tree growth offset part of Finland's rapid power-sector cuts.",
    article_url: "https://yle.fi/news",
    primary_evidence_url: "https://stat.fi/en",
    published_date: "2025-01-15",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-prt-renewables-71pct-2024",
    entity_id: "PRT",
    outlet_id: "prt.rtp",
    article_title: "Renewables cover 71% of Portugal's 2024 electricity consumption",
    claim_summary:
      "REN annual grid report verifies hydro (28%), wind (27%), and solar (10%) drove Portugal's highest modern renewable share.",
    article_url: "https://www.rtp.pt/noticias/",
    primary_evidence_url: "https://www.ren.pt/en-gb",
    published_date: "2025-01-06",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-grc-solar-curtailment-2024",
    entity_id: "GRC",
    outlet_id: "grc.ellinikahoaxes",
    article_title: "Fact-check confirms Greece crossed 55% renewable power share while curtailment rose",
    claim_summary:
      "IPTO grid data verifies rapid solar expansion alongside record midday curtailment prior to utility-scale battery deployment.",
    article_url: "https://www.ellinikahoaxes.gr/",
    primary_evidence_url: "https://ember-energy.org/",
    published_date: "2025-01-27",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-est-baltic-grid-sync-2025",
    entity_id: "EST",
    outlet_id: "est.err",
    article_title: "Estonia and Baltic neighbors synchronize power grid with Continental Europe",
    claim_summary:
      "Elering and ENTSO-E confirm completion of BRELL desynchronization and synchronous connection via Poland in February 2025.",
    article_url: "https://news.err.ee/",
    primary_evidence_url: "https://elering.ee/en",
    published_date: "2025-02-09",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-pol-coal-share-drop-2024",
    entity_id: "POL",
    outlet_id: "pol.oko-press",
    article_title: "Poland's coal share in electricity drops below 58% as wind and solar reach record high",
    claim_summary:
      "PSE grid telemetry confirms renewables generated nearly 30% of Poland's electricity in 2024, pushing coal to a historic low.",
    article_url: "https://oko.press/",
    primary_evidence_url: "https://www.pse.pl/",
    published_date: "2025-01-13",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-swe-fossilfree-grid-2024",
    entity_id: "SWE",
    outlet_id: "swe.svt",
    article_title: "Hydro, nuclear, and wind keep Sweden's electricity mix over 98% fossil-free",
    claim_summary:
      "Swedish Energy Agency statistics verify Sweden remained Europe's largest net power exporter with near-zero grid carbon intensity.",
    article_url: "https://www.svt.se/nyheter/",
    primary_evidence_url: "https://www.energimyndigheten.se/en/",
    published_date: "2025-01-20",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-nld-solar-wind-half-grid-2024",
    entity_id: "NLD",
    outlet_id: "nld.nos",
    article_title: "Renewables generate roughly 50% of Dutch electricity for the first time",
    claim_summary:
      "Statistics Netherlands (CBS) and TenneT data confirm offshore wind and rooftop solar crossed the half-way mark in 2024.",
    article_url: "https://nos.nl/",
    primary_evidence_url: "https://www.cbs.nl/en-gb",
    published_date: "2025-01-08",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-bel-offshore-wind-expansion-2024",
    entity_id: "BEL",
    outlet_id: "bel.vrt",
    article_title: "North Sea offshore wind and solar deliver record renewable share in Belgium",
    claim_summary:
      "Elia annual electricity data confirms combined wind and solar covered nearly 30% of Belgian electricity demand in 2024.",
    article_url: "https://www.vrt.be/vrtnws/en/",
    primary_evidence_url: "https://www.plan.be/index.php?lang=en",
    published_date: "2025-01-16",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-ita-renewables-hydro-rebound-2024",
    entity_id: "ITA",
    outlet_id: "ita.ansa",
    article_title: "Renewables cover over 41% of Italian electricity demand on hydro and solar surge",
    claim_summary:
      "Terna annual electricity balance confirms hydropower recovery and new solar PV installations lifted renewables above 41% in 2024.",
    article_url: "https://www.ansa.it/",
    primary_evidence_url: "https://www.terna.it/en",
    published_date: "2025-01-21",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-irl-wind-emissions-drop-2024",
    entity_id: "IRL",
    outlet_id: "irl.rte",
    article_title: "EPA confirms 6.8% drop in Ireland's national emissions while carbon-budget gap persists",
    claim_summary:
      "EPA Ireland greenhouse gas inventory verifies steep power-sector cuts alongside projected shortfalls on 2030 statutory budgets.",
    article_url: "https://www.rte.ie/news/",
    primary_evidence_url: "https://www.epa.ie/our-services/monitoring--assessment/climate-change/ghg/",
    published_date: "2025-01-14",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-nzl-renewable-grid-share-2024",
    entity_id: "NZL",
    outlet_id: "nzl.rnz",
    article_title: "Hydro and geothermal hold New Zealand electricity near 88% renewable",
    claim_summary:
      "MBIE quarterly energy statistics confirm high renewable grid generation while dry-year hydro storage volatility remains a policy risk.",
    article_url: "https://www.rnz.co.nz/news",
    primary_evidence_url: "https://www.mbie.govt.nz/",
    published_date: "2025-01-17",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-ukr-eu-reform-benchmark-2024",
    entity_id: "UKR",
    outlet_id: "ukr.suspilne",
    article_title: "EU Commission tracks Ukraine's anti-corruption and judicial selection benchmarks",
    claim_summary:
      "European Commission 2024 enlargement package documents restored public asset declarations alongside remaining lower-court vetting work.",
    article_url: "https://suspilne.media/",
    primary_evidence_url: "https://neighbourhood-enlargement.ec.europa.eu/ukraine_en",
    published_date: "2024-11-05",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-qat-lng-expansion-emissions-2024",
    entity_id: "QAT",
    outlet_id: "qat.aljazeera",
    article_title: "North Field LNG expansion and solar capacity additions reshape Qatar's energy profile",
    claim_summary:
      "IEA country statistics document new utility-scale solar alongside rising liquefied natural gas export capacity.",
    article_url: "https://www.aljazeera.com/economy/",
    primary_evidence_url: "https://www.iea.org/countries/qatar",
    published_date: "2025-01-19",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-egy-fx-inflation-adjustment-2024",
    entity_id: "EGY",
    outlet_id: "egy.madamasr",
    article_title: "CAPMAS tracks urban CPI moderation following Egypt's 2024 exchange-rate float",
    claim_summary:
      "CAPMAS and IMF program reviews verify headline inflation eased from 2023 peaks while household food and energy costs stayed elevated.",
    article_url: "https://www.madamasr.com/en/",
    primary_evidence_url: "https://www.imf.org/en/Countries/EGY",
    published_date: "2025-01-23",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-mar-renewables-capacity-2024",
    entity_id: "MAR",
    outlet_id: "mar.telquel",
    article_title: "Installed renewable capacity crosses 40% of Morocco's power mix",
    claim_summary:
      "IEA and Moroccan energy ministry figures confirm wind and solar exceeded 40% of installed capacity while coal still leads total generation.",
    article_url: "https://telquel.ma/",
    primary_evidence_url: "https://www.iea.org/countries/morocco",
    published_date: "2025-01-11",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-sgp-carbon-tax-stepup-2024",
    entity_id: "SGP",
    outlet_id: "sgp.cna",
    article_title: "Singapore raises national carbon tax fivefold to S$25 per tonne",
    claim_summary:
      "National Climate Change Secretariat statutory schedule confirms the 2024 rate increase with transitional allowances for trade-exposed sectors.",
    article_url: "https://www.channelnewsasia.com/sustainability",
    primary_evidence_url: "https://www.nccs.gov.sg/",
    published_date: "2025-01-09",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-eth-hydro-grid-share-2024",
    entity_id: "ETH",
    outlet_id: "eth.addisstandard",
    article_title: "Hydropower supplies over 90% of Ethiopia's electricity as regional exports grow",
    claim_summary:
      "IEA energy balances confirm low grid carbon intensity alongside vulnerability to multi-year rainfall variability.",
    article_url: "https://addisstandard.com/",
    primary_evidence_url: "https://www.iea.org/countries/ethiopia",
    published_date: "2025-01-24",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-rwa-imf-climate-facility-2024",
    entity_id: "RWA",
    outlet_id: "rwa.newtimes",
    article_title: "Rwanda completes IMF Resilience and Sustainability Facility climate reforms",
    claim_summary:
      "IMF country reports verify green budget tagging and climate-risk disclosure milestones implemented under the RSF program.",
    article_url: "https://www.newtimes.co.rw/",
    primary_evidence_url: "https://www.imf.org/en/Countries/RWA",
    published_date: "2025-01-13",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-jor-solar-wind-share-2024",
    entity_id: "JOR",
    outlet_id: "jor.7iber",
    article_title: "Solar and wind reach roughly 27% of Jordan's electricity generation",
    claim_summary:
      "IRENA and MEMR data verify rapid utility-scale solar growth alongside transmission bottlenecks requiring grid storage.",
    article_url: "https://www.7iber.com/",
    primary_evidence_url: "https://www.memr.gov.jo/",
    published_date: "2025-01-20",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-vnm-coal-solar-balance-2024",
    entity_id: "VNM",
    outlet_id: "vnm.vtv",
    article_title: "Direct Power Purchase decree opens corporate solar market as coal demand peaks",
    claim_summary:
      "IEA and Ember statistics confirm record industrial power demand lifted both renewable deployment and coal generation in 2024.",
    article_url: "https://vtv.vn/",
    primary_evidence_url: "https://www.iea.org/countries/viet-nam",
    published_date: "2025-01-25",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-tha-ev-adoption-growth-2024",
    entity_id: "THA",
    outlet_id: "tha.thaipbs",
    article_title: "Battery-electric vehicles surpass 12% of new passenger car sales in Thailand",
    claim_summary:
      "IEA Southeast Asia outlook verifies strong EV subsidy uptake while natural gas remains over half of national power generation.",
    article_url: "https://world.thaipbs.or.th/",
    primary_evidence_url: "https://www.iea.org/countries/thailand",
    published_date: "2025-01-18",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-mys-netr-solar-tenders-2024",
    entity_id: "MYS",
    outlet_id: "mys.malaysiakini",
    article_title: "Large-scale solar tenders expand under Malaysia's National Energy Transition Roadmap",
    claim_summary:
      "IEA country profiles verify growing utility solar pipelines while coal and gas still provide over 80% of Peninsular power.",
    article_url: "https://www.malaysiakini.com/",
    primary_evidence_url: "https://www.iea.org/countries/malaysia",
    published_date: "2025-01-22",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-bgd-lng-power-costs-2024",
    entity_id: "BGD",
    outlet_id: "bgd.thedailystar",
    article_title: "Imported LNG and capacity payments strain Bangladesh's power-sector finances",
    claim_summary:
      "World Bank and IEEFA fiscal assessments confirm fossil-fuel import exposure and slow utility solar rollout drive power subsidies.",
    article_url: "https://www.thedailystar.net/",
    primary_evidence_url: "https://www.worldbank.org/en/country/bangladesh",
    published_date: "2025-01-27",
    verification_mode: "reference_simulation",
  },
  {
    claim_id: "claim-cze-coal-decline-solar-2024",
    entity_id: "CZE",
    outlet_id: "cze.ct24",
    article_title: "Rooftop solar boom and nuclear baseload push Czech coal generation to multi-decade low",
    claim_summary:
      "IEA and ERÚ energy data confirm declining lignite electricity share while wind-permitting delays limit broader renewable gains.",
    article_url: "https://ct24.ceskatelevize.cz/",
    primary_evidence_url: "https://www.iea.org/countries/czech-republic",
    published_date: "2025-01-15",
    verification_mode: "reference_simulation",
  },
];

function makeReferenceVotes(): BridgingVoteInput[] {
  const votes: BridgingVoteInput[] = [];
  const pushVote = (voter: string, claimId: string, direction: BridgingVoteDirection) => {
    votes.push({
      voter_handle: voter,
      claim_id: claimId,
      nullifier_hash: deriveDeterministicNullifier("bridging_vote", claimId, `sim-secret:${voter}`),
      direction,
    });
  };

  // Two distinct latent camps (8 voters Camp A, 8 voters Camp B) established via
  // polarized reference topics so the matrix factorization separates camps cleanly.
  const campA = Array.from({ length: 8 }, (_, i) => `cohort-a-${String(i + 1).padStart(2, "0")}`);
  const campB = Array.from({ length: 8 }, (_, i) => `cohort-b-${String(i + 1).padStart(2, "0")}`);

  // Polarized Claim 1 (Camp A helpful, Camp B disputed) -> polarized_no_consensus
  for (const v of campA) pushVote(v, "claim-deu-housing-subsidy-debate", "helpful");
  for (const v of campB) pushVote(v, "claim-deu-housing-subsidy-debate", "disputed");

  // Polarized Claim 2 (Camp A disputed, Camp B helpful) -> polarized_no_consensus
  for (const v of campA) pushVote(v, "claim-usa-tariff-growth-debate", "disputed");
  for (const v of campB) pushVote(v, "claim-usa-tariff-growth-debate", "helpful");

  // Polarized Claim 3 (Camp A helpful, Camp B disputed) -> polarized_no_consensus
  for (const v of campA) pushVote(v, "claim-can-housing-starts-population-debate", "helpful");
  for (const v of campB) pushVote(v, "claim-can-housing-starts-population-debate", "disputed");

  // Polarized Claim 4 (Camp A disputed, Camp B helpful) -> polarized_no_consensus
  for (const v of campA) pushVote(v, "claim-idn-nickel-captive-coal-debate", "disputed");
  for (const v of campB) pushVote(v, "claim-idn-nickel-captive-coal-debate", "helpful");

  // Cross-partisan bridging helpful claims (both camps corroborate primary evidence;
  // isolated dissent rotates across individual voters rather than forming a correlated bloc)
  const helpfulClaims = [
    "claim-deu-renewables-2024",
    "claim-deu-lobby-disclosure-audit",
    "claim-fra-nuclear-grid-exports",
    "claim-gbr-nhs-waiting-list-trend",
    "claim-usa-cpi-shelter-component",
    "claim-aut-hydro-solar-share-2024",
    "claim-che-netzero-referendum-spending",
    "claim-nor-ev-registration-share-2024",
    "claim-esp-renewable-grid-record-2024",
    "claim-esp-public-procurement-transparency",
    "claim-bra-amazon-prodes-2024",
    "claim-tur-cpi-methodology-debate",
    "claim-jpn-wage-inflation-gap-2024",
    "claim-aus-rooftop-solar-negative-prices",
    "claim-ind-solar-capacity-milestone-2024",
    "claim-ken-geothermal-grid-share-2024",
    "claim-zaf-loadshedding-solar-drop-2024",
    "claim-nga-fuel-subsidy-cpi-2024",
    "claim-gha-public-debt-audit-2024",
    "claim-sen-solar-wind-capacity-2024",
    "claim-tun-water-stress-reservoirs-2024",
    "claim-chl-copper-lithium-royalty-2024",
    "claim-col-deforestation-shift-2024",
    "claim-arg-monthly-cpi-deceleration-2024",
    "claim-ury-clean-grid-2024",
    "claim-cri-ev-import-share-2024",
    "claim-per-amazon-forest-loss-2024",
    "claim-mex-minimum-wage-poverty-2024",
    "claim-phl-coal-grid-share-2024",
    "claim-kor-fertility-demographics-2024",
    "claim-dnk-agriculture-carbon-tax-2024",
    "claim-fin-forest-sink-shift-2024",
    "claim-prt-renewables-71pct-2024",
    "claim-grc-solar-curtailment-2024",
    "claim-est-baltic-grid-sync-2025",
    "claim-pol-coal-share-drop-2024",
    "claim-swe-fossilfree-grid-2024",
    "claim-nld-solar-wind-half-grid-2024",
    "claim-bel-offshore-wind-expansion-2024",
    "claim-ita-renewables-hydro-rebound-2024",
    "claim-irl-wind-emissions-drop-2024",
    "claim-nzl-renewable-grid-share-2024",
    "claim-ukr-eu-reform-benchmark-2024",
    "claim-qat-lng-expansion-emissions-2024",
    "claim-egy-fx-inflation-adjustment-2024",
    "claim-mar-renewables-capacity-2024",
    "claim-sgp-carbon-tax-stepup-2024",
    "claim-eth-hydro-grid-share-2024",
    "claim-rwa-imf-climate-facility-2024",
    "claim-jor-solar-wind-share-2024",
    "claim-vnm-coal-solar-balance-2024",
    "claim-tha-ev-adoption-growth-2024",
    "claim-mys-netr-solar-tenders-2024",
    "claim-bgd-lng-power-costs-2024",
    "claim-cze-coal-decline-solar-2024",
  ];
  helpfulClaims.forEach((claimId, claimIdx) => {
    campA.forEach((v, idx) =>
      pushVote(v, claimId, idx === claimIdx % campA.length ? "disputed" : "helpful"),
    );
    campB.forEach((v, idx) =>
      pushVote(v, claimId, idx === (claimIdx + 3) % campB.length ? "disputed" : "helpful"),
    );
  });

  // Cross-partisan bridging disputed claim (both camps agree primary source refutes headline)
  campA.forEach((v, idx) => pushVote(v, "claim-gbr-unadjusted-gdp-headline", idx === 2 ? "helpful" : "disputed"));
  campB.forEach((v, idx) => pushVote(v, "claim-gbr-unadjusted-gdp-headline", idx === 5 ? "helpful" : "disputed"));

  return votes;
}

export function buildPhase3Artifacts(
  manifest: Manifest,
  mediaContext: MediaContextSnapshot,
  generatedAtUtc = manifest.snapshot_id,
): {
  bridgingBundle: BridgingClaimsBundle;
  zkBundle: ZkAttestationBundle;
} {
  const outletIds = new Set(mediaContext.outlets.map((o) => o.outlet_id));
  const votes = makeReferenceVotes();
  const solved = solveBridgingConsensus(votes);

  const claims: BridgingClaimRecord[] = REFERENCE_BRIDGING_SEEDS.map((seed) => {
    if (!outletIds.has(seed.outlet_id)) {
      throw new Error(`Bridging claim "${seed.claim_id}" references unknown outlet_id "${seed.outlet_id}"`);
    }
    const factors = solved.claimFactors.get(seed.claim_id);
    const status = solved.claimStatuses.get(seed.claim_id);
    const root = solved.claimNullifierRoots.get(seed.claim_id);
    if (!factors || !status || !root) {
      throw new Error(`Missing solved bridging factors for claim "${seed.claim_id}"`);
    }
    return {
      ...seed,
      consensus_status: status,
      factors,
      nullifier_merkle_root: root,
      non_scored_guardrail: true,
    };
  });

  const bridgingBundle = BridgingClaimsBundleSchema.parse({
    schema_version: "1.0.0",
    generated_at_utc: generatedAtUtc,
    snapshot_id: manifest.snapshot_id,
    algorithm_id: "biruni-bridging-mf-v1",
    claims,
  });

  const attestations: ZkAttestationRecord[] = [
    {
      attestation_id: "zk-sim-snapshot-anchor-01",
      proof_class: "snapshot_anchor",
      verification_mode: "reference_simulation",
      network: "preview",
      contract_id: "midnight:preview:biruni-bridging-vote-v1",
      tx_ref: `sim-anchor-${manifest.artifacts.world_data.sha256.slice(0, 12)}`,
      nullifier_hash: deriveDeterministicNullifier(
        "snapshot_anchor",
        manifest.snapshot_id,
        manifest.artifacts.world_data.sha256,
      ),
      verified_rule_id: "rule:snapshot:manifest-root-v1",
      circuit_name: "anchor_snapshot_root",
      public_commitment_sha256: manifest.artifacts.world_data.sha256,
      attested_at_utc: generatedAtUtc,
      entity_id: null,
      threshold_claim: null,
      note: "Offline reference simulation binding world_data.json SHA-256 to Midnight Compact contract interface (awaiting live Preview/Preprod indexer).",
    },
    {
      attestation_id: "zk-sim-deu-co2-threshold-01",
      proof_class: "threshold_compliance",
      verification_mode: "reference_simulation",
      network: "preview",
      contract_id: "midnight:preview:biruni-threshold-attestation-v1",
      tx_ref: "sim-threshold-deu-co2-2025",
      nullifier_hash: deriveDeterministicNullifier(
        "threshold_compliance",
        "rule:esg:co2-per-capita-lte-7.5t:DEU",
        manifest.artifacts.world_data.sha256,
      ),
      verified_rule_id: "rule:esg:co2-per-capita-lte-7.5t",
      circuit_name: "prove_threshold_compliance",
      public_commitment_sha256: sha256Hex(
        `biruni:threshold:DEU:owid_co2_per_capita:lte:7.5:${manifest.artifacts.world_data.sha256}`,
      ),
      attested_at_utc: generatedAtUtc,
      entity_id: "DEU",
      threshold_claim: {
        entity_id: "DEU",
        indicator_id: "owid_co2_per_capita",
        rule_id: "rule:esg:co2-per-capita-lte-7.5t",
        operator: "lte",
        threshold_display: "<= 7.5 t CO2/capita",
        passed: true,
        private_inputs_disclosed: false,
      },
      note: "Reference simulation of Midnight selective-disclosure threshold proof: proves compliance <= 7.5 t/yr without disclosing private ledger inputs.",
    },
    {
      attestation_id: "zk-sim-bridging-batch-deu-01",
      proof_class: "citizen_bridging_vote",
      verification_mode: "reference_simulation",
      network: "preview",
      contract_id: "midnight:preview:biruni-bridging-vote-v1",
      tx_ref: "sim-bridging-batch-deu-renewables",
      nullifier_hash: solved.claimNullifierRoots.get("claim-deu-renewables-2024")!,
      verified_rule_id: "rule:bridging:claim-deu-renewables-2024",
      circuit_name: "submit_bridging_vote",
      public_commitment_sha256: solved.claimNullifierRoots.get("claim-deu-renewables-2024")!,
      attested_at_utc: generatedAtUtc,
      entity_id: "DEU",
      threshold_claim: null,
      note: "Reference simulation of 16 anonymous unique-human nullifier votes aggregated via biruni-bridging-mf-v1.",
    },
  ];

  const zkBundle = ZkAttestationBundleSchema.parse({
    schema_version: "1.0.0",
    generated_at_utc: generatedAtUtc,
    snapshot_id: manifest.snapshot_id,
    world_data_sha256: manifest.artifacts.world_data.sha256,
    indexer_endpoint: null,
    sponsor_policy: {
      sponsorship_enabled: true,
      mode: "simulation_only",
      max_proofs_per_nullifier_per_claim: 1,
      max_sponsored_tx_per_epoch: 500,
      epoch_duration_seconds: 86400,
      payer_is_not_authorizer: true,
    },
    attestations,
  });

  return { bridgingBundle, zkBundle };
}
