export type Source =
  | 'openalex'
  | 'arxiv'
  | 'semanticscholar'
  | 'ieee'
  | 'acm'
  | 'springer'
  | 'nature'
  | 'elsevier'
  | 'wiley'
  | 'science'
  | 'mdpi'
  | 'frontiers'
  | 'tandf'
  | 'oxford'
  | 'cambridge'
  | 'acs'
  | 'aps'
  | 'sage'
  | 'iop'
  | 'pubmed'
  | 'biorxiv'
  | 'medrxiv'
  | 'chemrxiv'
  | 'techrxiv'
  | 'psyarxiv'
  | 'socarxiv'
  | 'eartharxiv'
  | 'researchsquare'
  | 'preprintsorg'
  | 'ssrn'
  | 'osf'
  | 'crossref'
  | 'doaj'
  | 'hal'
  | 'plos'
  | 'zenodo'
  | 'eric';
export type SortMode = 'latest' | 'cited' | 'trending' | 'relevance';
export type PublicationType = 'peer-reviewed' | 'preprint' | 'other';

/** Unified paper schema (mirrors the server). */
export interface Paper {
  id: string;
  title: string;
  abstract: string;
  tldr?: string;
  authors: string[];
  institutions: string[];
  journal: string;
  year: number | null;
  date: string | null;
  citations: number;
  doi: string | null;
  pdfUrl: string | null;
  url: string;
  topics: string[];
  source: Source;
  field: string;
  isOpenAccess?: boolean;
  oaStatus?: string;
  oaUrl?: string | null;
  publicationType?: PublicationType;
  retracted?: boolean;
}

export interface FeedResponse {
  papers: Paper[];
  nextCursor: string | null;
  meta: { streams: Partial<Record<Source, 'ok' | 'error' | 'skipped'>>; warnings: string[] };
}

export type PubTypeFilter = 'all' | 'peer-reviewed' | 'preprint';

export interface FeedQuery {
  topics: string[];
  authors?: string[];
  journals?: string[];
  keywords?: string[];
  sort: SortMode;
  q?: string;
  source?: 'all' | Source;
  limit?: number;
  yearFrom?: number;
  yearTo?: number;
  oaOnly?: boolean;
  pubType?: PubTypeFilter;
  minCitations?: number;
  author?: string;
  journal?: string;
  excludeRetracted?: boolean;
}

export interface LitePaper {
  id: string;
  title: string;
  field: string;
  topics: string[];
}

export interface GraphNode {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  citations: number;
  field: string;
  journal: string;
  doi: string | null;
  url: string;
  kind: 'center' | 'reference' | 'citing' | 'similar';
}

export interface CitationGraph {
  center: GraphNode;
  references: GraphNode[];
  citedBy: GraphNode[];
  similar: GraphNode[];
}

export interface PaperSection {
  heading: string;
  text: string;
}

export interface FullPaperText {
  available: boolean;
  source: 'arxiv-html' | 'pmc-bioc' | 'oa-pdf' | 'user' | 'none';
  sourceLabel: string;
  pageCount?: number;
  charCount: number;
  sections: PaperSection[];
  fullText: string;
  pdfUrl?: string | null;
}

export interface SimplifyResponse {
  available: boolean;
  provider?: string;
  model?: string;
  message?: string;
  eli5?: string;
  studentLevel?: string;
  expertLevel?: string;
  dataset?: string;
  keyTakeaways?: string[];
  whyItMatters?: string;
  limitations?: string[];
  usedFullText?: boolean;
  fullTextSource?: string;
}

export interface ReviewRow {
  paperId: string;
  title: string;
  citation: string;
  problem: string;
  method: string;
  dataset: string;
  results: string;
  limitations: string;
  usedFullText?: boolean;
  fullTextSource?: string;
}

export interface ReviewResult {
  available: boolean;
  table: ReviewRow[];
  relatedWork: string;
  themes: string[];
  gaps?: string[];
  focus?: string;
  fullTextCount?: number;
  message?: string;
}

export interface GlossaryResult {
  term: string;
  definition: string;
  inContext?: string;
  source: 'ai' | 'wikipedia' | 'unavailable';
  url?: string;
}

export interface Flashcard {
  front: string;
  back: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface StudyDeckResult {
  available: boolean;
  cards: Flashcard[];
  quiz: QuizQuestion[];
  message?: string;
}

export interface TranslateResult {
  targetLang: string;
  languageLabel: string;
  translatedTitle: string;
  translatedAbstract: string;
  provider: 'ai' | 'mymemory';
}

export interface DigestSection {
  kind: 'topic' | 'author' | 'journal' | 'keyword';
  label: string;
  papers: Paper[];
}

export interface DigestResult {
  period: 'daily' | 'weekly';
  generatedAt: string;
  totalPapers: number;
  sections: DigestSection[];
  markdown: string;
  html: string;
  emailConfigured: boolean;
  emailSent: boolean;
  emailMessage?: string;
}
