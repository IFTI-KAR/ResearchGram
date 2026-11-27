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
export type SourceFilter = 'all' | Source;
export type PublicationType = 'peer-reviewed' | 'preprint' | 'other';

/** The single, unified paper shape returned by every endpoint. */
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
  /** Research-field slug used for colour mapping, e.g. "ai", "medicine". */
  field: string;
  /** Quality & open-access signals */
  isOpenAccess?: boolean;
  oaStatus?: string;
  oaUrl?: string | null;
  publicationType?: PublicationType;
  retracted?: boolean;
}

export type PubTypeFilter = 'all' | 'peer-reviewed' | 'preprint';

export interface FeedParams {
  source: SourceFilter;
  topics: string[];
  authors?: string[];
  journals?: string[];
  keywords?: string[];
  q: string;
  sort: SortMode;
  cursor: string;
  limit: number;
  yearFrom?: number;
  yearTo?: number;
  oaOnly?: boolean;
  pubType?: PubTypeFilter;
  minCitations?: number;
  author?: string;
  journal?: string;
  excludeRetracted?: boolean;
}

export interface FeedResult {
  papers: Paper[];
  nextCursor: string | null;
  meta: {
    streams: Partial<Record<Source, 'ok' | 'error' | 'skipped'>>;
    warnings: string[];
  };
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
