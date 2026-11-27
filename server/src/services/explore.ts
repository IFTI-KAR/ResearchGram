import { cached } from '../cache/cache.js';
import { getFeed } from './feed.js';
import { FIELDS } from './fields.js';
import type { Paper } from '../types.js';

export interface ExploreSection {
  field: string;
  label: string;
  papers: Paper[];
}

const EXPLORE_TTL = 60 * 30;
const EXPLORE_FIELDS = [
  'ai',
  'medicine',
  'physics',
  'neuroscience',
  'climate',
  'biology',
  'economics',
  'space',
];

export function getTrending(limit = 8): Promise<Paper[]> {
  return cached(`trending:${limit}`, EXPLORE_TTL, async () => {
    const r = await getFeed({
      source: 'openalex',
      topics: [],
      q: '',
      sort: 'trending',
      cursor: '',
      limit,
    });
    return r.papers;
  });
}

export function getExplore(): Promise<{ sections: ExploreSection[] }> {
  return cached('explore', EXPLORE_TTL, async () => {
    const settled = await Promise.allSettled(
      EXPLORE_FIELDS.map(async (slug): Promise<ExploreSection> => {
        const r = await getFeed({
          source: 'openalex',
          topics: [slug],
          q: '',
          sort: 'trending',
          cursor: '',
          limit: 9,
        });
        return {
          field: slug,
          label: FIELDS.find((f) => f.slug === slug)?.label ?? slug,
          papers: r.papers,
        };
      }),
    );
    const sections = settled.flatMap((s) =>
      s.status === 'fulfilled' && s.value.papers.length ? [s.value] : [],
    );
    if (!sections.length) throw new Error('Explore unavailable');
    return { sections };
  });
}
