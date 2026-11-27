import { describe, expect, it } from 'vitest';
import type { Paper, ReviewResult } from '../types/paper';
import {
  collectionToBibTeX,
  collectionToBibliography,
  collectionToCSLJson,
  collectionToCSV,
  collectionToRIS,
  inTextCitation,
  toAPA,
  toBibTeX,
  toChicago,
  toHarvard,
  toIEEE,
  toMLA,
  toRIS,
  toVancouver,
} from './citation';
import { citationsLabel, hashtag, initials, relativeDate } from './format';
import { reviewToCsv, reviewToLatex, reviewToMarkdown } from './reviewExport';
import { computeReadingStats } from './streaks';

const sample: Paper = {
  id: 'W42',
  title: 'Attention Is All You Need',
  abstract: 'We propose a new simple network architecture.',
  authors: ['Ashish Vaswani', 'Noam Shazeer', 'Niki Parmar'],
  institutions: ['Google Research'],
  journal: 'NeurIPS',
  year: 2017,
  date: '2017-06-12',
  citations: 123456,
  doi: '10.48550/arXiv.1706.03762',
  pdfUrl: 'https://arxiv.org/pdf/1706.03762',
  url: 'https://doi.org/10.48550/arXiv.1706.03762',
  topics: ['Machine Learning', 'Natural Language Processing'],
  source: 'openalex',
  field: 'ai',
};

const preprintSample: Paper = {
  ...sample,
  id: 'arxiv:2401.12345',
  journal: 'arXiv',
  year: 2024,
  doi: null,
  url: 'https://arxiv.org/abs/2401.12345',
  source: 'arxiv',
  publicationType: 'preprint',
};

describe('citation formatting', () => {
  it('formats APA, MLA, IEEE, Chicago, Harvard, and Vancouver citations', () => {
    expect(toAPA(sample)).toBe(
      'Vaswani, A., Shazeer, N., & Parmar, N. (2017). Attention Is All You Need. NeurIPS. https://doi.org/10.48550/arXiv.1706.03762',
    );
    expect(toMLA(sample)).toBe(
      'Vaswani, Ashish, et al. "Attention Is All You Need." NeurIPS, 2017, https://doi.org/10.48550/arXiv.1706.03762.',
    );
    expect(toIEEE(sample)).toBe(
      'A. Vaswani, N. Shazeer, and N. Parmar, "Attention Is All You Need," NeurIPS, 2017, doi: 10.48550/arXiv.1706.03762.',
    );
    expect(toChicago(sample)).toBe(
      'Vaswani, Ashish, Noam Shazeer, and Niki Parmar. "Attention Is All You Need." NeurIPS (2017). https://doi.org/10.48550/arXiv.1706.03762.',
    );
    expect(toHarvard(sample)).toBe(
      "Vaswani, A., Shazeer, N. and Parmar, N. (2017) 'Attention Is All You Need', NeurIPS. doi:10.48550/arXiv.1706.03762.",
    );
    expect(toVancouver(sample)).toBe(
      'Vaswani A, Shazeer N, Parmar N. Attention Is All You Need. NeurIPS. 2017. doi:10.48550/arXiv.1706.03762',
    );
  });

  it('formats in-text citations across styles', () => {
    expect(inTextCitation(sample, 'apa')).toBe('(Vaswani et al., 2017)');
    expect(inTextCitation(sample, 'mla')).toBe('(Vaswani et al.)');
    expect(inTextCitation(sample, 'ieee')).toBe('[1]');
    expect(inTextCitation(sample, 'vancouver')).toBe('(1)');
    expect(inTextCitation({ ...sample, authors: ['Ada Lovelace', 'Charles Babbage'] }, 'apa')).toBe(
      '(Lovelace & Babbage, 2017)',
    );
  });

  it('formats BibTeX, RIS, CSL-JSON, CSV, and deduplicated collection exports', () => {
    const bib = toBibTeX(sample);
    expect(bib).toContain('@article{vaswani2017attention,');
    expect(bib).toContain('title = {Attention Is All You Need}');
    expect(bib).toContain('eprint = {1706.03762}');
    expect(bib).toContain('doi = {10.48550/arXiv.1706.03762}');

    const preBib = toBibTeX(preprintSample);
    expect(preBib).toContain('@misc{vaswani2024attention,');
    expect(preBib).toContain('archivePrefix = {arXiv}');

    const ris = toRIS(sample);
    expect(ris).toContain('TY  - JOUR');
    expect(ris).toContain('TI  - Attention Is All You Need');
    expect(ris).toContain('AU  - Vaswani, Ashish');
    expect(ris).toContain('DO  - 10.48550/arXiv.1706.03762');
    expect(ris).toContain('ER  - ');
    expect(toRIS(preprintSample)).toContain('TY  - UNPB');

    const bulkBib = collectionToBibTeX([sample, sample]);
    expect(bulkBib).toContain('@article{vaswani2017attention,');
    expect(bulkBib).toContain('@article{vaswani2017attention_2,');
    expect(collectionToRIS([sample, sample]).split('ER  - ').length).toBe(3);

    const csl = JSON.parse(collectionToCSLJson([sample])) as { id: string; DOI?: string }[];
    expect(csl).toHaveLength(1);
    expect(csl[0]?.DOI).toBe('10.48550/arXiv.1706.03762');

    const csv = collectionToCSV([sample]);
    expect(csv).toContain('Title,Authors,Year,Venue,Citations,DOI,URL,OpenAccess');
    expect(csv).toContain('"Attention Is All You Need"');

    expect(collectionToBibliography([sample], 'ieee')).toMatch(/^\[1\] A\. Vaswani/);
  });
});

describe('literature review exports', () => {
  const review: ReviewResult = {
    available: true,
    focus: 'Efficiency and scaling',
    themes: ['Self-attention', 'Parallel training'],
    gaps: ['Long-context memory scaling remains open.'],
    table: [
      {
        paperId: sample.id,
        citation: 'Vaswani et al. (2017)',
        title: sample.title,
        problem: 'Recurrent sequence bottlenecks',
        method: 'Multi-head self-attention',
        dataset: 'WMT 2014 EN-DE & EN-FR',
        results: '28.4 BLEU on EN-DE',
        limitations: 'Quadratic attention cost',
      },
    ],
    relatedWork: 'Vaswani et al. (2017) introduced the Transformer architecture.',
  };

  it('exports Markdown, CSV, and LaTeX with focus, gaps, and chosen citation style', () => {
    const md = reviewToMarkdown(review, [sample], 'ieee');
    expect(md).toContain('**Research Focus:** Efficiency and scaling');
    expect(md).toContain('## Open Research Gaps & Future Directions');
    expect(md).toContain('## References (IEEE)');
    expect(md).toContain('[1] A. Vaswani');

    const csv = reviewToCsv(review);
    expect(csv).toContain('Citation,Title,Problem,Method,Dataset / Sample,Results,Limitations');
    expect(csv).toContain('"Multi-head self-attention"');

    const tex = reviewToLatex(review, [sample], 'ieee');
    expect(tex).toContain('\\begin{table*}[t]');
    expect(tex).toContain('\\subsection{Open Research Gaps}');
    expect(tex).toContain('\\begin{thebibliography}{99}');
    expect(tex).toContain('WMT 2014 EN-DE \\& EN-FR');
  });
});

describe('format helpers', () => {
  it('formats relative dates cleanly', () => {
    const now = Date.parse('2026-11-27T12:00:00Z');
    expect(relativeDate('2026-11-27T11:59:30Z', now)).toBe('now');
    expect(relativeDate('2026-11-27T11:40:00Z', now)).toBe('20m');
    expect(relativeDate('2026-11-27T06:00:00Z', now)).toBe('6h');
    expect(relativeDate('2026-11-25T12:00:00Z', now)).toBe('2d');
    expect(relativeDate('2026-11-10T12:00:00Z', now)).toBe('2w');
  });

  it('generates initials, hashtags, and citation labels', () => {
    expect(initials('Ada Lovelace')).toBe('AL');
    expect(initials('Aristotle')).toBe('A');
    expect(hashtag('Machine Learning')).toBe('#machinelearning');
    expect(citationsLabel({ citations: 1234, source: 'openalex' })).toBe('1,234 citations');
    expect(citationsLabel({ citations: 1, source: 'openalex' })).toBe('1 citation');
    expect(citationsLabel({ citations: 0, source: 'arxiv' })).toBe(
      'New preprint · no citations yet',
    );
  });
});

describe('reading streaks', () => {
  it('calculates current streak, longest streak, and weekly counts', () => {
    const stats = computeReadingStats(
      {
        '2026-11-10': 2,
        '2026-11-11': 1,
        '2026-11-12': 3,
        '2026-11-13': 1,
        '2026-11-25': 2,
        '2026-11-26': 4,
        '2026-11-27': 1,
      },
      '2026-11-27',
    );
    expect(stats.currentStreak).toBe(3);
    expect(stats.longestStreak).toBe(4);
    expect(stats.thisWeekCount).toBe(7);
    expect(stats.last7Days).toHaveLength(7);
  });
});
