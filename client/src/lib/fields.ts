import {
  Atom,
  Brain,
  Cloudy,
  Cpu,
  Dna,
  FlaskConical,
  Gem,
  Laptop,
  Rocket,
  Sigma,
  Smile,
  Sparkles,
  Stethoscope,
  TrendingUp,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export type PatternKind = 'dots' | 'grid' | 'waves' | 'rings' | 'hex' | 'plus' | 'lines' | 'stars';

export interface FieldTheme {
  slug: string;
  label: string;
  from: string;
  to: string;
  pattern: PatternKind;
  icon: LucideIcon;
}

/** One consistent colour identity per research field (white text passes AA-large on all). */
export const FIELD_THEMES: Record<string, FieldTheme> = {
  ai: { slug: 'ai', label: 'AI', from: '#6d28d9', to: '#1d4ed8', pattern: 'grid', icon: Cpu },
  cs: {
    slug: 'cs',
    label: 'Computer Science',
    from: '#0e7490',
    to: '#4338ca',
    pattern: 'dots',
    icon: Laptop,
  },
  medicine: {
    slug: 'medicine',
    label: 'Medicine',
    from: '#b91c1c',
    to: '#be185d',
    pattern: 'plus',
    icon: Stethoscope,
  },
  physics: {
    slug: 'physics',
    label: 'Physics',
    from: '#1e40af',
    to: '#0e7490',
    pattern: 'rings',
    icon: Atom,
  },
  biology: {
    slug: 'biology',
    label: 'Biology',
    from: '#15803d',
    to: '#0f766e',
    pattern: 'hex',
    icon: Dna,
  },
  chemistry: {
    slug: 'chemistry',
    label: 'Chemistry',
    from: '#c2410c',
    to: '#a21caf',
    pattern: 'hex',
    icon: FlaskConical,
  },
  economics: {
    slug: 'economics',
    label: 'Economics',
    from: '#a16207',
    to: '#166534',
    pattern: 'lines',
    icon: TrendingUp,
  },
  climate: {
    slug: 'climate',
    label: 'Climate',
    from: '#0369a1',
    to: '#15803d',
    pattern: 'waves',
    icon: Cloudy,
  },
  neuroscience: {
    slug: 'neuroscience',
    label: 'Neuroscience',
    from: '#be185d',
    to: '#6d28d9',
    pattern: 'dots',
    icon: Brain,
  },
  math: {
    slug: 'math',
    label: 'Math',
    from: '#1e293b',
    to: '#4f46e5',
    pattern: 'grid',
    icon: Sigma,
  },
  psychology: {
    slug: 'psychology',
    label: 'Psychology',
    from: '#a21caf',
    to: '#be123c',
    pattern: 'rings',
    icon: Smile,
  },
  space: {
    slug: 'space',
    label: 'Space',
    from: '#1e1b4b',
    to: '#7e22ce',
    pattern: 'stars',
    icon: Rocket,
  },
  engineering: {
    slug: 'engineering',
    label: 'Engineering',
    from: '#374151',
    to: '#c2410c',
    pattern: 'lines',
    icon: Wrench,
  },
  materials: {
    slug: 'materials',
    label: 'Materials',
    from: '#115e59',
    to: '#9333ea',
    pattern: 'hex',
    icon: Gem,
  },
  social: {
    slug: 'social',
    label: 'Society',
    from: '#9a3412',
    to: '#be123c',
    pattern: 'waves',
    icon: Users,
  },
  other: {
    slug: 'other',
    label: 'Research',
    from: '#52525b',
    to: '#27272a',
    pattern: 'dots',
    icon: Sparkles,
  },
};

/** Fields shown in the Stories row, in order. */
export const STORY_FIELDS = [
  'ai',
  'medicine',
  'physics',
  'biology',
  'chemistry',
  'economics',
  'climate',
  'neuroscience',
  'math',
  'psychology',
  'space',
  'engineering',
  'materials',
  'social',
] as const;

export const fieldTheme = (slug: string): FieldTheme => FIELD_THEMES[slug] ?? FIELD_THEMES.other!;

export const isField = (key: string) => key in FIELD_THEMES && key !== 'other' && key !== 'cs';

/** Human label for a topic key (field slug or free-text topic). */
export const topicLabel = (key: string) => (isField(key) ? fieldTheme(key).label : key);
