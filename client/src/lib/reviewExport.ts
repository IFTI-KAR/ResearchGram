import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { Paper, ReviewResult } from '../types/paper';
import { formatCitation, type TextCitationStyle } from './citation';

const mdCell = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
const csvCell = (s: string) => `"${s.replace(/"/g, '""').replace(/\r?\n/g, ' ').trim()}"`;
const texEscape = (s: string) =>
  s
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}')
    .replace(/\r?\n/g, ' ')
    .trim();

export function reviewToMarkdown(
  review: ReviewResult,
  papers: Paper[],
  citeStyle: TextCitationStyle = 'apa',
): string {
  const lines: string[] = [
    '# Literature Review Synthesis',
    `_Generated with Researchgram on ${new Date().toISOString().slice(0, 10)} · ${papers.length} papers_`,
    '',
  ];

  if (review.focus) {
    lines.push(`**Research Focus:** ${review.focus}`, '');
  }

  if (review.themes.length > 0) {
    lines.push('## Key Themes', ...review.themes.map((t) => `- ${t}`), '');
  }

  lines.push(
    '## Comparison Matrix',
    '',
    '| Paper | Problem | Method | Dataset / Sample | Key Results | Limitations |',
    '| --- | --- | --- | --- | --- | --- |',
    ...review.table.map(
      (r) =>
        `| **${mdCell(r.citation)}**<br/>${mdCell(r.title)} | ${mdCell(r.problem)} | ${mdCell(r.method)} | ${mdCell(r.dataset)} | ${mdCell(r.results)} | ${mdCell(r.limitations)} |`,
    ),
    '',
  );

  if (review.relatedWork) {
    lines.push('## Draft Related Work', '', review.relatedWork, '');
  }

  if (review.gaps && review.gaps.length > 0) {
    lines.push(
      '## Open Research Gaps & Future Directions',
      ...review.gaps.map((g) => `- ${g}`),
      '',
    );
  }

  lines.push(
    `## References (${citeStyle.toUpperCase()})`,
    '',
    ...papers.map((p, i) =>
      citeStyle === 'ieee'
        ? `[${i + 1}] ${formatCitation(p, citeStyle)}`
        : `${i + 1}. ${formatCitation(p, citeStyle)}`,
    ),
    '',
  );
  return lines.join('\n');
}

export function reviewToCsv(review: ReviewResult): string {
  const header = [
    'Citation',
    'Title',
    'Problem',
    'Method',
    'Dataset / Sample',
    'Results',
    'Limitations',
  ];
  const rows = review.table.map((r) =>
    [r.citation, r.title, r.problem, r.method, r.dataset, r.results, r.limitations]
      .map(csvCell)
      .join(','),
  );
  return `\uFEFF${header.join(',')}\n${rows.join('\n')}\n`;
}

export function reviewToLatex(
  review: ReviewResult,
  papers: Paper[],
  citeStyle: TextCitationStyle = 'ieee',
): string {
  const lines: string[] = [
    '% Generated with Researchgram — requires \\usepackage{booktabs,array}',
    '\\section{Related Work}',
    '',
  ];
  if (review.focus) {
    lines.push(`% Research Focus: ${review.focus}`, '');
  }
  if (review.relatedWork) {
    lines.push(
      ...review.relatedWork
        .split(/\n\n+/)
        .map((p) => texEscape(p))
        .filter(Boolean)
        .flatMap((p) => [p, '']),
    );
  }
  lines.push(
    '\\begin{table*}[t]',
    '\\centering',
    '\\caption{Comparison of Selected Literature}',
    '\\small',
    '\\begin{tabular}{@{}p{2.6cm}p{2.4cm}p{2.6cm}p{2.2cm}p{2.8cm}p{2.4cm}@{}}',
    '\\toprule',
    '\\textbf{Paper} & \\textbf{Problem} & \\textbf{Method} & \\textbf{Dataset} & \\textbf{Results} & \\textbf{Limitations} \\\\',
    '\\midrule',
    ...review.table.map(
      (r) =>
        `\\textbf{${texEscape(r.citation)}} ${texEscape(r.title)} & ${texEscape(r.problem)} & ${texEscape(r.method)} & ${texEscape(r.dataset)} & ${texEscape(r.results)} & ${texEscape(r.limitations)} \\\\`,
    ),
    '\\bottomrule',
    '\\end{tabular}',
    '\\end{table*}',
    '',
  );
  if (review.gaps && review.gaps.length > 0) {
    lines.push(
      '\\subsection{Open Research Gaps}',
      '\\begin{itemize}',
      ...review.gaps.map((g) => `  \\item ${texEscape(g)}`),
      '\\end{itemize}',
      '',
    );
  }
  lines.push(
    `% References (${citeStyle.toUpperCase()})`,
    '\\begin{thebibliography}{99}',
    ...papers.map((p, i) => `\\bibitem{ref${i + 1}} ${texEscape(formatCitation(p, citeStyle))}`),
    '\\end{thebibliography}',
    '',
  );
  return lines.join('\n');
}

export async function reviewToDocxBlob(
  review: ReviewResult,
  papers: Paper[],
  citeStyle: TextCitationStyle = 'apa',
): Promise<Blob> {
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'D4D4D8' };
  const borders = { top: border, bottom: border, left: border, right: border };

  const headers = ['Paper', 'Problem', 'Method', 'Dataset', 'Results', 'Limitations'];
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map(
      (h) =>
        new TableCell({
          borders,
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F4F4F5' },
          children: [
            new Paragraph({
              children: [new TextRun({ text: h, bold: true, size: 20 })],
            }),
          ],
        }),
    ),
  });

  const bodyRows = review.table.map(
    (r) =>
      new TableRow({
        children: [
          `${r.citation}\n${r.title}`,
          r.problem,
          r.method,
          r.dataset,
          r.results,
          r.limitations,
        ].map(
          (val, idx) =>
            new TableCell({
              borders,
              children: [
                new Paragraph({
                  children: [new TextRun({ text: val, bold: idx === 0, size: 18 })],
                }),
              ],
            }),
        ),
      }),
  );

  const children: (Paragraph | Table)[] = [
    new Paragraph({
      text: 'Literature Review Synthesis',
      heading: HeadingLevel.TITLE,
    }),
    new Paragraph({
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: `Generated with Researchgram · ${papers.length} selected papers · ${new Date().toISOString().slice(0, 10)}`,
          italics: true,
          color: '666666',
          size: 20,
        }),
      ],
    }),
  ];

  if (review.focus) {
    children.push(
      new Paragraph({
        spacing: { after: 200 },
        children: [
          new TextRun({ text: 'Research Focus: ', bold: true, size: 22 }),
          new TextRun({ text: review.focus, size: 22 }),
        ],
      }),
    );
  }

  if (review.themes.length > 0) {
    children.push(new Paragraph({ text: 'Key Themes', heading: HeadingLevel.HEADING_1 }));
    for (const theme of review.themes) {
      children.push(new Paragraph({ text: theme, bullet: { level: 0 } }));
    }
  }

  children.push(
    new Paragraph({
      text: 'Comparison Matrix',
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 240, after: 120 },
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [headerRow, ...bodyRows],
    }),
  );

  if (review.relatedWork) {
    children.push(
      new Paragraph({
        text: 'Draft Related Work',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 280, after: 120 },
      }),
    );
    for (const para of review.relatedWork.split(/\n\n+/)) {
      if (para.trim()) {
        children.push(
          new Paragraph({
            text: para.trim(),
            alignment: AlignmentType.JUSTIFIED,
            spacing: { after: 160 },
          }),
        );
      }
    }
  }

  if (review.gaps && review.gaps.length > 0) {
    children.push(
      new Paragraph({
        text: 'Open Research Gaps & Future Directions',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 120 },
      }),
    );
    for (const gap of review.gaps) {
      children.push(new Paragraph({ text: gap, bullet: { level: 0 } }));
    }
  }

  children.push(
    new Paragraph({
      text: `References (${citeStyle.toUpperCase()})`,
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 280, after: 120 },
    }),
    ...papers.map(
      (p, i) =>
        new Paragraph({
          text:
            citeStyle === 'ieee'
              ? `[${i + 1}] ${formatCitation(p, citeStyle)}`
              : formatCitation(p, citeStyle),
          spacing: { after: 100 },
        }),
    ),
  );

  const doc = new Document({
    sections: [{ children }],
  });
  return Packer.toBlob(doc);
}
