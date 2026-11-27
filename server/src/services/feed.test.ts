import { describe, expect, it } from 'vitest';
import { buildArxivQuery } from './arxiv.js';
import { applyPostFilters, sharedSearchFilters } from './feed.js';
import type { FeedParams, Paper } from '../types.js';

const baseParams: FeedParams = {
  source: 'all',
  topics: [],
  q: 'transformer',
  sort: 'relevance',
  cursor: '',
  limit: 20,
};

const mkPaper = (overrides: Partial<Paper> = {}): Paper => ({
  id: 'W1',
  title: 'Test Paper',
  abstract: 'A concise abstract.',
  authors: ['Ashish Vaswani'],
  institutions: ['Google'],
  journal: 'Nature',
  year: 2023,
  date: '2023-05-01',
  citations: 150,
  doi: '10.1000/test',
  pdfUrl: 'https://example.org/p.pdf',
  url: 'https://doi.org/10.1000/test',
  topics: ['AI'],
  source: 'openalex',
  field: 'ai',
  isOpenAccess: true,
  publicationType: 'peer-reviewed',
  retracted: false,
  ...overrides,
});

describe('sharedSearchFilters', () => {
  it('returns empty list when no advanced filters are set', () => {
    expect(sharedSearchFilters(baseParams)).toEqual([]);
  });

  it('maps year range, OA, peer-reviewed, citations, author, journal source IDs, and retraction', () => {
    const filters = sharedSearchFilters(
      {
        ...baseParams,
        yearFrom: 2021,
        yearTo: 2025,
        oaOnly: true,
        pubType: 'peer-reviewed',
        minCitations: 100,
        author: 'Yoshua Bengio, Jr.',
        journal: 'Nature',
        excludeRetracted: true,
      },
      ['S137773608'],
    );
    expect(filters).toEqual([
      'from_publication_date:2021-01-01',
      'to_publication_date:2025-12-31',
      'is_oa:true',
      'type:article|review',
      'primary_location.source.type:journal',
      'cited_by_count:>99',
      'raw_author_name.search:Yoshua Bengio  Jr.',
      'primary_location.source.id:S137773608',
      'is_retracted:false',
    ]);
  });

  it('maps preprint type filter', () => {
    expect(sharedSearchFilters({ ...baseParams, pubType: 'preprint' })).toEqual(['type:preprint']);
  });
});

describe('applyPostFilters', () => {
  it('filters by year range, citations, OA, publication type, and retraction', () => {
    const papers = [
      mkPaper({
        id: 'W1',
        year: 2024,
        citations: 200,
        isOpenAccess: true,
        publicationType: 'peer-reviewed',
      }),
      mkPaper({ id: 'W2', year: 2019, citations: 500 }),
      mkPaper({ id: 'W3', year: 2024, citations: 5 }),
      mkPaper({ id: 'W4', year: 2024, citations: 200, isOpenAccess: false, pdfUrl: null }),
      mkPaper({ id: 'W5', year: 2024, citations: 200, publicationType: 'preprint' }),
      mkPaper({ id: 'W6', year: 2024, citations: 200, retracted: true }),
      mkPaper({ id: 'W7', year: null, citations: 200 }),
    ];
    const filtered = applyPostFilters(papers, {
      ...baseParams,
      yearFrom: 2021,
      yearTo: 2025,
      minCitations: 100,
      oaOnly: true,
      pubType: 'peer-reviewed',
      excludeRetracted: true,
    });
    expect(filtered.map((p) => p.id)).toEqual(['W1']);
  });

  it('filters non-OpenAlex sources by author and journal substring', () => {
    const papers = [
      mkPaper({ id: 'arxiv:1', source: 'arxiv', authors: ['Jane Doe'], journal: 'arXiv (cs.LG)' }),
      mkPaper({
        id: 'arxiv:2',
        source: 'arxiv',
        authors: ['John Smith'],
        journal: 'arXiv (cs.CV)',
      }),
    ];
    expect(
      applyPostFilters(papers, { ...baseParams, author: 'jane', journal: 'cs.lg' }).map(
        (p) => p.id,
      ),
    ).toEqual(['arxiv:1']);
  });
});

describe('buildArxivQuery', () => {
  it('appends submittedDate range when yearFrom or yearTo is provided', () => {
    const q = buildArxivQuery({
      cats: ['cs.AI'],
      texts: [],
      q: 'transformer',
      yearFrom: 2022,
      yearTo: 2024,
    });
    expect(q).toBe(
      '((all:transformer) AND (cat:cs.AI)) AND submittedDate:[202201010000 TO 202412312359]',
    );
  });
});
