/** Research fields shown as Stories / topic chips. Maps each to OpenAlex + arXiv queries. */
export interface FieldDef {
  slug: string;
  label: string;
  oa?: { key: 'field' | 'subfield'; ids: string[] };
  arxivCats: string[];
  keywords: string[];
}

export const FIELDS: FieldDef[] = [
  {
    slug: 'ai',
    label: 'AI',
    oa: { key: 'subfield', ids: ['1702'] },
    arxivCats: ['cs.AI', 'cs.LG', 'cs.CL', 'cs.CV', 'stat.ML'],
    keywords: ['artificial intelligence'],
  },
  {
    slug: 'medicine',
    label: 'Medicine',
    oa: { key: 'field', ids: ['27'] },
    arxivCats: [],
    keywords: ['medicine'],
  },
  {
    slug: 'physics',
    label: 'Physics',
    oa: { key: 'field', ids: ['31'] },
    arxivCats: ['physics.*', 'quant-ph', 'cond-mat.*', 'hep-th', 'hep-ph', 'astro-ph.*', 'gr-qc'],
    keywords: ['physics'],
  },
  {
    slug: 'biology',
    label: 'Biology',
    oa: { key: 'field', ids: ['11', '13'] },
    arxivCats: ['q-bio.*'],
    keywords: ['biology'],
  },
  {
    slug: 'chemistry',
    label: 'Chemistry',
    oa: { key: 'field', ids: ['16'] },
    arxivCats: ['physics.chem-ph'],
    keywords: ['chemistry'],
  },
  {
    slug: 'economics',
    label: 'Economics',
    oa: { key: 'field', ids: ['20'] },
    arxivCats: ['econ.*', 'q-fin.*'],
    keywords: ['economics'],
  },
  {
    slug: 'climate',
    label: 'Climate',
    oa: { key: 'subfield', ids: ['2306', '1902'] },
    arxivCats: ['physics.ao-ph'],
    keywords: ['climate change'],
  },
  {
    slug: 'neuroscience',
    label: 'Neuroscience',
    oa: { key: 'field', ids: ['28'] },
    arxivCats: ['q-bio.NC'],
    keywords: ['neuroscience'],
  },
  {
    slug: 'math',
    label: 'Math',
    oa: { key: 'field', ids: ['26'] },
    arxivCats: ['math.*'],
    keywords: ['mathematics'],
  },
  {
    slug: 'psychology',
    label: 'Psychology',
    oa: { key: 'field', ids: ['32'] },
    arxivCats: [],
    keywords: ['psychology'],
  },
  {
    slug: 'space',
    label: 'Space',
    oa: { key: 'subfield', ids: ['3103'] },
    arxivCats: ['astro-ph.*'],
    keywords: ['astrophysics'],
  },
  {
    slug: 'engineering',
    label: 'Engineering',
    oa: { key: 'field', ids: ['22'] },
    arxivCats: ['eess.*'],
    keywords: ['engineering'],
  },
  {
    slug: 'materials',
    label: 'Materials',
    oa: { key: 'field', ids: ['25'] },
    arxivCats: ['cond-mat.mtrl-sci'],
    keywords: ['materials science'],
  },
  {
    slug: 'social',
    label: 'Society',
    oa: { key: 'field', ids: ['33'] },
    arxivCats: ['cs.CY', 'physics.soc-ph'],
    keywords: ['social science'],
  },
];

const bySlug = new Map(FIELDS.map((f) => [f.slug, f]));
const byLabel = new Map(FIELDS.map((f) => [f.label.toLowerCase(), f]));

export function findField(topic: string): FieldDef | undefined {
  const t = topic.trim().toLowerCase();
  return bySlug.get(t) ?? byLabel.get(t);
}

const OA_FIELD_SLUG: Record<string, string> = {
  '17': 'cs',
  '27': 'medicine',
  '31': 'physics',
  '11': 'biology',
  '13': 'biology',
  '24': 'biology',
  '16': 'chemistry',
  '15': 'chemistry',
  '20': 'economics',
  '14': 'economics',
  '18': 'economics',
  '23': 'climate',
  '19': 'climate',
  '28': 'neuroscience',
  '26': 'math',
  '32': 'psychology',
  '22': 'engineering',
  '21': 'engineering',
  '25': 'materials',
  '33': 'social',
  '12': 'social',
  '29': 'medicine',
  '30': 'medicine',
  '35': 'medicine',
  '36': 'medicine',
  '34': 'biology',
};
const OA_SUBFIELD_SLUG: Record<string, string> = {
  '1702': 'ai',
  '3103': 'space',
  '2306': 'climate',
  '1902': 'climate',
  '1910': 'climate',
};

const idTail = (id: string | undefined) => id?.split('/').pop() ?? '';

export function fieldSlugFromOpenAlex(
  topic: { field?: { id?: string }; subfield?: { id?: string } } | null | undefined,
): string {
  if (!topic) return 'other';
  return (
    OA_SUBFIELD_SLUG[idTail(topic.subfield?.id)] ??
    OA_FIELD_SLUG[idTail(topic.field?.id)] ??
    'other'
  );
}

const ARXIV_NAMES: Record<string, string> = {
  'cs.AI': 'Artificial Intelligence',
  'cs.LG': 'Machine Learning',
  'cs.CL': 'Computation and Language',
  'cs.CV': 'Computer Vision',
  'cs.RO': 'Robotics',
  'cs.CR': 'Cryptography and Security',
  'cs.SE': 'Software Engineering',
  'cs.DS': 'Data Structures and Algorithms',
  'cs.CY': 'Computers and Society',
  'cs.HC': 'Human-Computer Interaction',
  'cs.IR': 'Information Retrieval',
  'cs.NE': 'Neural and Evolutionary Computing',
  'stat.ML': 'Machine Learning',
  'quant-ph': 'Quantum Physics',
  'hep-th': 'High Energy Physics',
  'hep-ph': 'High Energy Physics',
  'gr-qc': 'General Relativity',
  'astro-ph': 'Astrophysics',
  'q-bio.NC': 'Neuroscience',
  'q-bio.GN': 'Genomics',
  'q-bio.BM': 'Biomolecules',
  'physics.ao-ph': 'Climate Physics',
  'physics.chem-ph': 'Chemical Physics',
  'math.PR': 'Probability',
  'math.CO': 'Combinatorics',
  'math.AP': 'Analysis of PDEs',
  'math.OC': 'Optimization and Control',
  'econ.GN': 'Economics',
  'econ.EM': 'Econometrics',
  'eess.SP': 'Signal Processing',
  'eess.IV': 'Image and Video Processing',
  'cond-mat.mtrl-sci': 'Materials Science',
};

export function arxivCategoryName(cat: string): string {
  if (ARXIV_NAMES[cat]) return ARXIV_NAMES[cat]!;
  const base = cat.split('.')[0]!;
  const group: Record<string, string> = {
    cs: 'Computer Science',
    math: 'Mathematics',
    physics: 'Physics',
    'astro-ph': 'Astrophysics',
    'cond-mat': 'Condensed Matter',
    'q-bio': 'Quantitative Biology',
    'q-fin': 'Quantitative Finance',
    stat: 'Statistics',
    eess: 'Electrical Engineering',
    econ: 'Economics',
    nlin: 'Nonlinear Sciences',
  };
  return group[base] ?? cat;
}

export function fieldSlugFromArxiv(cat: string): string {
  if (['cs.AI', 'cs.LG', 'cs.CL', 'cs.CV', 'cs.NE', 'stat.ML', 'cs.IR'].includes(cat)) return 'ai';
  if (cat === 'physics.ao-ph') return 'climate';
  if (cat === 'physics.chem-ph') return 'chemistry';
  if (cat === 'q-bio.NC') return 'neuroscience';
  if (cat === 'cond-mat.mtrl-sci') return 'materials';
  if (cat === 'cs.CY' || cat === 'physics.soc-ph') return 'social';
  const base = cat.split('.')[0]!;
  const map: Record<string, string> = {
    cs: 'cs',
    math: 'math',
    stat: 'math',
    physics: 'physics',
    'astro-ph': 'space',
    'cond-mat': 'physics',
    'hep-th': 'physics',
    'hep-ph': 'physics',
    'hep-ex': 'physics',
    'hep-lat': 'physics',
    'gr-qc': 'physics',
    'quant-ph': 'physics',
    'nucl-th': 'physics',
    'nucl-ex': 'physics',
    nlin: 'physics',
    'q-bio': 'biology',
    econ: 'economics',
    'q-fin': 'economics',
    eess: 'engineering',
  };
  return map[base] ?? 'other';
}

const TEXT_FIELD_PATTERNS: [string, RegExp][] = [
  [
    'ai',
    /\b(llm|transformer|neural network|deep learning|machine learning|reinforcement learning|diffusion model|artificial intelligence|natural language processing|computer vision)\b/i,
  ],
  [
    'neuroscience',
    /\b(neuroscien|cortex|synap|hippocamp|alzheimer|parkinson|fmri|eeg|neuron|brain imaging)\b/i,
  ],
  [
    'medicine',
    /\b(clinical|patient|cancer|tumor|tumour|vaccine|therapy|diagnosis|hospital|disease|cardio|oncology|epidemiol|surgical|covid|sars-cov|medical|biomedical|pharma)\b/i,
  ],
  [
    'biology',
    /\b(crispr|genome|genomic|protein|cell|rna|dna|microbi|ecology|evolution|species|molecular biology|gene expression|bacteri)\b/i,
  ],
  [
    'chemistry',
    /\b(catalys|molecule|molecular|polymer|synthesis|electrochem|spectroscop|organic chemistry|inorganic|solvent|reaction kinetics|chemical)\b/i,
  ],
  [
    'physics',
    /\b(quantum|photon|particle|relativity|superconduct|plasma|optics|condensed matter|thermodynamic|boson|fermion|gravitational)\b/i,
  ],
  [
    'space',
    /\b(exoplanet|galaxy|galaxies|astrophys|cosmolog|black hole|supernova|telescope|mars|solar system|astronomy)\b/i,
  ],
  [
    'climate',
    /\b(climate|carbon emission|warming|glacier|atmospher|biodiversity|deforestation|renewable energy|sustainability|ecosystem|hydrolog)\b/i,
  ],
  [
    'psychology',
    /\b(psycholog|cognitive|memory|anxiety|depression|behavioral|behavioural|mental health|perception|child development)\b/i,
  ],
  [
    'economics',
    /\b(econom|inflation|monetary|finance|financial|market|asset pricing|gdp|fiscal|trade policy|labor market|cryptocurrenc)\b/i,
  ],
  [
    'math',
    /\b(theorem|algebra|topology|stochastic|differential equation|combinator|manifold|prime number|graph theory|optimization)\b/i,
  ],
  [
    'materials',
    /\b(nanomaterial|graphene|perovskite|battery|electrolyte|alloy|semiconductor|thin film|composite material|crystal structure)\b/i,
  ],
  [
    'engineering',
    /\b(robotics|antenna|circuit|wireless|5g|6g|sensor|actuator|structural engineering|aerodynamic|manufacturing|power grid)\b/i,
  ],
  [
    'cs',
    /\b(algorithm|compiler|distributed system|database|cybersecurity|cryptograph|blockchain|software engineering|operating system)\b/i,
  ],
  [
    'social',
    /\b(education|classroom|student|curriculum|sociolog|political|policy|governance|inequality|democracy|media|journalism|legal|law)\b/i,
  ],
];

export function fieldSlugFromText(text: string, fallback = 'other'): string {
  for (const [slug, re] of TEXT_FIELD_PATTERNS) {
    if (re.test(text)) return slug;
  }
  return fallback;
}
