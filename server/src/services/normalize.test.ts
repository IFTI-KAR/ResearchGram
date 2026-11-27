import { describe, expect, it } from 'vitest';
import { dedupePapers, normalizeDoi } from '../utils/dedupe.js';
import { buildArxivQuery, normalizeArxivEntry, parseArxivFeed } from './arxiv.js';
import { fieldSlugFromOpenAlex } from './fields.js';
import { normalizeOpenAlexWork, type OpenAlexWork } from './openalex.js';
import { normalizeS2Paper } from './semanticScholar.js';
import type { Paper } from '../types.js';

const work: OpenAlexWork = {
  id: 'https://openalex.org/W123',
  title: 'Deep <i>Learning</i> for Cells',
  doi: 'https://doi.org/10.1000/ABC',
  publication_year: 2025,
  publication_date: '2025-03-04',
  cited_by_count: 42,
  authorships: [
    { author: { display_name: 'Ada Lovelace' }, institutions: [{ display_name: 'Analytical U' }] },
    {
      author: { display_name: 'Alan Turing' },
      institutions: [{ display_name: 'Analytical U' }, { display_name: 'Bletchley' }],
    },
  ],
  primary_location: {
    source: { display_name: 'Nature' },
    pdf_url: null,
    landing_page_url: 'https://x.test',
  },
  best_oa_location: { pdf_url: 'https://x.test/p.pdf' },
  primary_topic: {
    display_name: 'Cell Biology',
    field: { id: 'https://openalex.org/fields/13' },
    subfield: { id: 'https://openalex.org/subfields/1307' },
  },
  topics: [{ display_name: 'Cell Biology' }, { display_name: 'Deep Learning' }],
  keywords: [{ display_name: 'segmentation' }],
  abstract_inverted_index: { We: [0], study: [1], cells: [2] },
};

describe('normalizeOpenAlexWork', () => {
  it('maps to the unified Paper schema', () => {
    const p = normalizeOpenAlexWork(work)!;
    expect(p).toMatchObject({
      id: 'W123',
      title: 'Deep Learning for Cells',
      abstract: 'We study cells',
      authors: ['Ada Lovelace', 'Alan Turing'],
      institutions: ['Analytical U', 'Bletchley'],
      journal: 'Nature',
      year: 2025,
      date: '2025-03-04',
      citations: 42,
      doi: '10.1000/ABC',
      pdfUrl: 'https://x.test/p.pdf',
      url: 'https://doi.org/10.1000/ABC',
      source: 'openalex',
      field: 'biology',
    });
    expect(p.topics).toEqual(['Cell Biology', 'Deep Learning', 'segmentation']);
  });

  it('falls back to raw_author_name when display_name is missing', () => {
    const p = normalizeOpenAlexWork({
      ...work,
      authorships: [{ author: { display_name: null }, raw_author_name: 'Grace Hopper' }],
    })!;
    expect(p.authors).toEqual(['Grace Hopper']);
  });

  it('drops works without an abstract or title', () => {
    expect(normalizeOpenAlexWork({ ...work, abstract_inverted_index: null })).toBeNull();
    expect(normalizeOpenAlexWork({ ...work, title: '', display_name: null })).toBeNull();
  });

  it('prefers AI subfield over its parent field', () => {
    expect(
      fieldSlugFromOpenAlex({
        field: { id: 'https://openalex.org/fields/17' },
        subfield: { id: 'https://openalex.org/subfields/1702' },
      }),
    ).toBe('ai');
  });
});

const ATOM = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom" xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/">
  <opensearch:totalResults>1234</opensearch:totalResults>
  <entry>
    <id>http://arxiv.org/abs/2611.34942v2</id>
    <published>2026-11-25T18:59:57Z</published>
    <title>Spectrum
      Adaptation</title>
    <summary>  End-to-end   learning replaces coding.
    </summary>
    <author><name>Jane Roe</name><arxiv:affiliation>MIT</arxiv:affiliation></author>
    <author><name>John Doe</name></author>
    <link href="http://arxiv.org/abs/2611.34942v2" rel="alternate" type="text/html"/>
    <link href="http://arxiv.org/pdf/2611.34942v2" rel="related" type="application/pdf" title="pdf"/>
    <arxiv:primary_category term="cs.AI"/>
    <category term="cs.AI"/><category term="cs.LG"/>
  </entry>
</feed>`;

describe('arXiv normalizer', () => {
  it('parses Atom XML into unified papers', () => {
    const { papers, total } = parseArxivFeed(ATOM);
    expect(total).toBe(1234);
    expect(papers).toHaveLength(1);
    expect(papers[0]).toMatchObject({
      id: 'arxiv:2611.34942',
      title: 'Spectrum Adaptation',
      abstract: 'End-to-end learning replaces coding.',
      authors: ['Jane Roe', 'John Doe'],
      institutions: ['MIT'],
      pdfUrl: 'https://arxiv.org/pdf/2611.34942v2',
      url: 'https://arxiv.org/abs/2611.34942v2',
      doi: '10.48550/arXiv.2611.34942',
      citations: 0,
      source: 'arxiv',
      field: 'ai',
      year: 2026,
    });
    expect(papers[0]!.topics).toEqual(['Artificial Intelligence', 'Machine Learning']);
  });

  it('returns null for entries lacking a summary', () => {
    expect(normalizeArxivEntry({ id: 'http://arxiv.org/abs/1', title: 'x' })).toBeNull();
  });

  it('builds search queries', () => {
    expect(buildArxivQuery({ cats: ['cs.AI', 'cs.LG'], texts: [] })).toBe(
      '(cat:cs.AI OR cat:cs.LG)',
    );
    expect(buildArxivQuery({ cats: [], texts: ['machine learning'] })).toBe(
      '(all:"machine learning")',
    );
    expect(buildArxivQuery({ cats: ['cs.AI'], texts: [], q: 'graph networks' })).toBe(
      '(all:graph AND all:networks) AND (cat:cs.AI)',
    );
  });
});

describe('Semantic Scholar normalizer', () => {
  it('keeps the TL;DR', () => {
    const p = normalizeS2Paper({
      paperId: 'abc123',
      title: 'T',
      abstract: 'A',
      tldr: { text: 'Short version.' },
      citationCount: 7,
      year: 2024,
      externalIds: { DOI: '10.1/XYZ' },
      fieldsOfStudy: ['Computer Science'],
      authors: [{ name: 'A B', affiliations: ['Uni'] }],
    })!;
    expect(p).toMatchObject({
      id: 's2:abc123',
      tldr: 'Short version.',
      citations: 7,
      doi: '10.1/xyz',
      field: 'cs',
      institutions: ['Uni'],
    });
  });
});

const mk = (o: Partial<Paper>): Paper => ({
  id: 'x',
  title: 'T',
  abstract: 'abc',
  authors: [],
  institutions: [],
  journal: 'j',
  year: 2024,
  date: null,
  citations: 0,
  doi: null,
  pdfUrl: null,
  url: 'u',
  topics: [],
  source: 'openalex',
  field: 'ai',
  ...o,
});

describe('dedupe', () => {
  it('normalizes DOIs', () => {
    expect(normalizeDoi('https://doi.org/10.1/ABC')).toBe('10.1/abc');
    expect(normalizeDoi(null)).toBeNull();
  });

  it('merges duplicates by DOI keeping the richest data', () => {
    const a = mk({ id: 'W1', doi: '10.1/abc', citations: 5, title: 'Alpha Beta Gamma Paper' });
    const b = mk({
      id: 'arxiv:1',
      doi: '10.1/ABC',
      tldr: 'tl',
      pdfUrl: 'p.pdf',
      title: 'different title',
      source: 'arxiv',
    });
    const out = dedupePapers([a, b]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: 'W1', tldr: 'tl', pdfUrl: 'p.pdf', citations: 5 });
  });

  it('merges duplicates by title when DOIs are missing', () => {
    const out = dedupePapers([
      mk({ id: '1', title: 'A Very Long Title!' }),
      mk({ id: '2', title: 'a very long title' }),
    ]);
    expect(out).toHaveLength(1);
  });
});
