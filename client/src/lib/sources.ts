import type { Source } from '../types/paper';

export interface SourceMeta {
  id: Source;
  label: string;
  shortLabel: string;
  group: 'publishers' | 'preprints' | 'indexes' | 'databases';
  isPreprint?: boolean;
}

export const SOURCE_LIST: SourceMeta[] = [
  // Major academic publishers & digital libraries (IEEE, ACM, Springer, Elsevier, Nature...)
  { id: 'ieee', label: 'IEEE Xplore', shortLabel: 'IEEE', group: 'publishers' },
  { id: 'acm', label: 'ACM', shortLabel: 'ACM', group: 'publishers' },
  { id: 'springer', label: 'Springer Nature', shortLabel: 'Springer', group: 'publishers' },
  { id: 'nature', label: 'Nature', shortLabel: 'Nature', group: 'publishers' },
  { id: 'elsevier', label: 'Elsevier', shortLabel: 'Elsevier', group: 'publishers' },
  { id: 'wiley', label: 'Wiley', shortLabel: 'Wiley', group: 'publishers' },
  { id: 'science', label: 'Science (AAAS)', shortLabel: 'Science', group: 'publishers' },
  { id: 'mdpi', label: 'MDPI', shortLabel: 'MDPI', group: 'publishers' },
  { id: 'frontiers', label: 'Frontiers', shortLabel: 'Frontiers', group: 'publishers' },
  { id: 'tandf', label: 'Taylor & Francis', shortLabel: 'T&F', group: 'publishers' },
  { id: 'oxford', label: 'Oxford', shortLabel: 'Oxford', group: 'publishers' },
  { id: 'cambridge', label: 'Cambridge', shortLabel: 'Cambridge', group: 'publishers' },
  { id: 'acs', label: 'ACS (Chemistry)', shortLabel: 'ACS', group: 'publishers' },
  { id: 'aps', label: 'APS (Physics)', shortLabel: 'APS', group: 'publishers' },
  { id: 'sage', label: 'SAGE', shortLabel: 'SAGE', group: 'publishers' },
  { id: 'iop', label: 'IOP Publishing', shortLabel: 'IOP', group: 'publishers' },

  // Preprint servers (like arXiv)
  { id: 'arxiv', label: 'arXiv', shortLabel: 'arXiv', group: 'preprints', isPreprint: true },
  { id: 'biorxiv', label: 'bioRxiv', shortLabel: 'bioRxiv', group: 'preprints', isPreprint: true },
  { id: 'medrxiv', label: 'medRxiv', shortLabel: 'medRxiv', group: 'preprints', isPreprint: true },
  {
    id: 'chemrxiv',
    label: 'ChemRxiv',
    shortLabel: 'ChemRxiv',
    group: 'preprints',
    isPreprint: true,
  },
  {
    id: 'techrxiv',
    label: 'TechRxiv',
    shortLabel: 'TechRxiv',
    group: 'preprints',
    isPreprint: true,
  },
  {
    id: 'psyarxiv',
    label: 'PsyArXiv',
    shortLabel: 'PsyArXiv',
    group: 'preprints',
    isPreprint: true,
  },
  {
    id: 'socarxiv',
    label: 'SocArXiv',
    shortLabel: 'SocArXiv',
    group: 'preprints',
    isPreprint: true,
  },
  {
    id: 'eartharxiv',
    label: 'EarthArXiv',
    shortLabel: 'EarthArXiv',
    group: 'preprints',
    isPreprint: true,
  },
  { id: 'ssrn', label: 'SSRN', shortLabel: 'SSRN', group: 'preprints', isPreprint: true },
  {
    id: 'researchsquare',
    label: 'Research Square',
    shortLabel: 'Research Sq.',
    group: 'preprints',
    isPreprint: true,
  },
  {
    id: 'preprintsorg',
    label: 'Preprints.org',
    shortLabel: 'Preprints',
    group: 'preprints',
    isPreprint: true,
  },
  { id: 'osf', label: 'OSF Preprints', shortLabel: 'OSF', group: 'preprints', isPreprint: true },

  // Multi-disciplinary indexes & archives
  { id: 'openalex', label: 'OpenAlex', shortLabel: 'OpenAlex', group: 'indexes' },
  { id: 'semanticscholar', label: 'Semantic Scholar', shortLabel: 'S2', group: 'indexes' },
  { id: 'crossref', label: 'Crossref', shortLabel: 'Crossref', group: 'indexes' },
  { id: 'doaj', label: 'DOAJ', shortLabel: 'DOAJ', group: 'indexes' },
  { id: 'hal', label: 'HAL', shortLabel: 'HAL', group: 'indexes' },
  { id: 'zenodo', label: 'Zenodo', shortLabel: 'Zenodo', group: 'indexes' },

  // Domain databases
  { id: 'pubmed', label: 'PubMed', shortLabel: 'PubMed', group: 'databases' },
  { id: 'plos', label: 'PLOS', shortLabel: 'PLOS', group: 'databases' },
  { id: 'eric', label: 'ERIC', shortLabel: 'ERIC', group: 'databases' },
];

const BY_ID = new Map<Source, SourceMeta>(SOURCE_LIST.map((s) => [s.id, s]));

export function isValidSource(raw: string | null | undefined): raw is Source {
  return Boolean(raw && BY_ID.has(raw as Source));
}

export function sourceLabel(source: Source): string {
  return BY_ID.get(source)?.label ?? source;
}

export function sourceShortLabel(source: Source): string {
  return BY_ID.get(source)?.shortLabel ?? source;
}

export function isPreprintSource(source: Source): boolean {
  return Boolean(BY_ID.get(source)?.isPreprint);
}
