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

  it('prioritizes nested Experiment & Appendix dataset sections even inside long papers', () => {
    const longMethod = 'Mathematical derivation and diffusion equations. '.repeat(260);
    const full: FullPaperText = {
      available: true,
      source: 'arxiv-html',
      sourceLabel: 'arXiv HTML',
      charCount: longMethod.length * 2 + 1200,
      fullText: longMethod + longMethod + 'extra',
      sections: [
        { heading: '1 Introduction', text: longMethod },
        { heading: '3 Video diffusion models', text: longMethod },
        { heading: '4 Experiments', text: 'We evaluate across four video benchmarks.' },
        {
          heading: '4.1 Unconditional video modeling',
          text: 'We train on UCF-101 (13,320 videos at 64x64 resolution, 16 frames).',
        },
        {
          heading: '4.2 Video prediction',
          text: 'Evaluated on BAIR Robot Pushing (43,264 training videos) and Kinetics-600 (392K training videos).',
        },
        {
          heading: '4.3 Text-conditioned video generation',
          text: 'Trained on an internal dataset of 10 million text-video pairs.',
        },
        { heading: 'Appendix A Details and hyperparameters', text: 'Training details follow.' },
        {
          heading: 'A.3 Kinetics',
          text: 'Kinetics-600 uses 16-frame clips at 64x64 resolution with 5 conditioning frames.',
        },
      ],
    };

    const focused = buildFocusedPaperContext(full, 4000, 'tell about dataset size numbers');
    expect(focused).toContain('UCF-101');
    expect(focused).toContain('BAIR Robot Pushing');
    expect(focused).toContain('Kinetics-600');
    expect(focused).toContain('10 million text-video pairs');
  });

  it('rejects non-PDF buffers cleanly', async () => {
    const htmlBytes = new TextEncoder().encode('<html><body>Paywall login</body></html>');
    expect(await extractPdfBuffer(htmlBytes)).toBeNull();
  });
});
