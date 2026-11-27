import { cached } from '../cache/cache.js';
import { config } from '../config.js';
import { normalizeDoi } from '../utils/dedupe.js';
import { fetchJson } from '../utils/http.js';

export interface UnpaywallInfo {
  isOa: boolean;
  oaStatus: string;
  pdfUrl: string | null;
  landingUrl: string | null;
  hostType: string | null;
}

interface RawUnpaywallLocation {
  url_for_pdf?: string | null;
  url?: string | null;
  host_type?: string | null;
}

interface RawUnpaywall {
  is_oa?: boolean;
  oa_status?: string;
  best_oa_location?: RawUnpaywallLocation | null;
  oa_locations?: RawUnpaywallLocation[];
}

const DAY_SECONDS = 60 * 60 * 24;

/** Look up legal Open Access copies for a DOI via the free Unpaywall API. */
export async function lookupUnpaywall(
  doi: string | null | undefined,
): Promise<UnpaywallInfo | null> {
  const clean = normalizeDoi(doi);
  if (!clean) return null;

  return cached(`unpaywall:${clean}`, DAY_SECONDS, async () => {
    try {
      const url = `https://api.unpaywall.org/v2/${encodeURIComponent(clean)}?email=${encodeURIComponent(config.unpaywallEmail)}`;
      const data = await fetchJson<RawUnpaywall>(url, {
        service: 'Unpaywall',
        timeoutMs: 4500,
        retries: 0,
      });
      const best = data.best_oa_location;
      const pdfUrl =
        best?.url_for_pdf ?? data.oa_locations?.find((l) => l.url_for_pdf)?.url_for_pdf ?? null;
      const landingUrl = best?.url ?? data.oa_locations?.[0]?.url ?? null;
      return {
        isOa: Boolean(data.is_oa),
        oaStatus: data.oa_status ?? 'closed',
        pdfUrl,
        landingUrl,
        hostType: best?.host_type ?? null,
      };
    } catch {
      return null;
    }
  });
}
