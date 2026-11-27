import { describe, expect, it } from 'vitest';
import { cleanAbstract, reconstructAbstract } from './abstract.js';

describe('reconstructAbstract', () => {
  it('rebuilds text in position order', () => {
    expect(reconstructAbstract({ world: [1], Hello: [0], '!': [2] })).toBe('Hello world !');
  });

  it('handles words that occur several times', () => {
    const idx = { the: [0, 3], cat: [1], sat: [2], mat: [4] };
    expect(reconstructAbstract(idx)).toBe('the cat sat the mat');
  });

  it('skips gaps in positions without emitting "undefined"', () => {
    const out = reconstructAbstract({ a: [0], b: [5] });
    expect(out).toBe('a b');
    expect(out).not.toContain('undefined');
  });

  it('returns empty string for null, undefined, empty and malformed input', () => {
    expect(reconstructAbstract(null)).toBe('');
    expect(reconstructAbstract(undefined)).toBe('');
    expect(reconstructAbstract({})).toBe('');
    expect(reconstructAbstract({ a: 'nope' } as never)).toBe('');
    expect(reconstructAbstract({ a: [-1, 1.5, 9_999_999] })).toBe('');
  });

  it('strips JATS/HTML tags, entities and a leading "Abstract" label', () => {
    const idx = { Abstract: [0], '<jats:p>Cells': [1], '&amp;': [2], 'tissues</jats:p>': [3] };
    expect(reconstructAbstract(idx)).toBe('Cells & tissues');
  });
});

describe('cleanAbstract', () => {
  it('collapses whitespace', () => {
    expect(cleanAbstract('  Abstract:  one \n two  ')).toBe('one two');
  });
  it('keeps text that is only the word Abstract', () => {
    expect(cleanAbstract('Abstract')).toBe('Abstract');
  });
});
