import { describe, expect, it } from 'vitest';
import {
  buildFocusedPaperContext,
  extractPdfBuffer,
  parseTextIntoSections,
  type FullPaperText,
} from './paperText.js';

describe('full-paper extraction and dataset section prioritization', () => {
  it('splits academic text into sections and stops before References', () => {
    const raw = `1. Introduction
We introduce a scalable transformer architecture for biomedical text understanding and reasoning across long clinical documents.

2. Datasets and Evaluation Setup
We evaluate on PubMedQA (1,000 expert-annotated QA pairs), BioASQ Task 11B, and MIMIC-IV clinical notes (42,500 discharge summaries).

3. Results
Our method achieves 82.4% accuracy on PubMedQA, outperforming strong baselines by 4.1 points.

References
[1] Vaswani et al. 2017. Attention Is All You Need.`;

    const sections = parseTextIntoSections(raw);
    expect(sections.map((s) => s.heading)).toEqual([
      '1. Introduction',
      '2. Datasets and Evaluation Setup',
      '3. Results',
    ]);
    expect(sections.some((s) => s.text.includes('Vaswani'))).toBe(false);
  });

  it('prioritizes Dataset and Method sections over long Introductions within tight context budgets', () => {
    const longIntro = 'Introductory background paragraph. '.repeat(250);
    const full: FullPaperText = {
      available: true,
      source: 'oa-pdf',
      sourceLabel: 'Open-Access PDF',
      pageCount: 14,
      charCount: longIntro.length + 600,
      fullText: '',
      sections: [
        { heading: '1. Introduction', text: longIntro },
        { heading: '2. Related Work', text: longIntro },
        {
          heading: '3. Method',
          text: 'We train a sparse mixture-of-experts encoder using contrastive alignment.',
        },
        {
          heading: '4. Datasets and Benchmarks',
          text: 'Evaluated on ImageNet-1K (1.28M images), MS-COCO, and CIFAR-100 with 80/10/10 splits.',
        },
      ],
    };

    const focused = buildFocusedPaperContext(full, 1500);
    expect(focused).toContain('ImageNet-1K (1.28M images)');
    expect(focused).toContain('sparse mixture-of-experts');
    expect(focused.indexOf('Datasets and Benchmarks')).toBeLessThan(focused.indexOf('3. Method'));
  });

  it('rejects non-PDF buffers cleanly', async () => {
    const htmlBytes = new TextEncoder().encode('<html><body>Paywall login</body></html>');
    expect(await extractPdfBuffer(htmlBytes)).toBeNull();
  });
});
