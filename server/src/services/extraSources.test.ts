import { describe, expect, it } from 'vitest';
import { normalizeEuropePmcItem } from './europepmc.js';
import { parsePubMedXml } from './pubmed.js';
import {
  decodeCrossrefId,
  encodeCrossrefId,
  normalizeCrossrefItem,
  normalizeDoajArticle,
  normalizeEricDoc,
  normalizeHalDoc,
  normalizeOsfPreprint,
  normalizePlosDoc,
  normalizeZenodoRecord,
} from './extraSources.js';

describe('Europe PMC normalizer', () => {
  it('normalizes bioRxiv preprint items and strips HTML tags', () => {
    const p = normalizeEuropePmcItem(
      {
        id: 'PPR1354099',
        source: 'PPR',
        doi: '10.1101/2026.01.01.123456',
        title: 'CRISPR editing in <i>E. coli</i>',
        abstractText: '<h4>ABSTRACT</h4> We demonstrate rapid genome editing.',
        authorList: {
          author: [
            { firstName: 'Jane', lastName: 'Doe', fullName: 'Doe J' },
            { fullName: 'Smith A' },
          ],
        },
        pubYear: '2026',
        firstPublicationDate: '2026-01-05',
        citedByCount: 4,
        bookOrReportDetails: { publisher: 'bioRxiv' },
      },
      'biorxiv',
    );
    expect(p).not.toBeNull();
    expect(p?.id).toBe('epmc:PPR:PPR1354099');
    expect(p?.source).toBe('biorxiv');
    expect(p?.title).toBe('CRISPR editing in E. coli');
    expect(p?.abstract).toBe('We demonstrate rapid genome editing.');
    expect(p?.authors).toEqual(['Jane Doe', 'Smith A']);
    expect(p?.publicationType).toBe('preprint');
    expect(p?.isOpenAccess).toBe(true);
    expect(p?.citations).toBe(4);
  });

  it('normalizes PubMed MED items as peer-reviewed', () => {
    const p = normalizeEuropePmcItem(
      {
        id: '42771304',
        source: 'MED',
        title: 'Clinical Oncology Trial',
        abstractText: 'A randomized controlled clinical trial of targeted therapy.',
        authorString: 'Alice Chen, Bob Lee.',
        journalInfo: {
          yearOfPublication: 2025,
          journal: { title: 'The Lancet' },
        },
        citedByCount: 88,
        isOpenAccess: 'Y',
      },
      'pubmed',
    );
    expect(p?.id).toBe('epmc:MED:42771304');
    expect(p?.source).toBe('pubmed');
    expect(p?.publicationType).toBe('peer-reviewed');
    expect(p?.journal).toBe('The Lancet');
    expect(p?.field).toBe('medicine');
  });
});

describe('NCBI PubMed XML parser', () => {
  it('parses PubMed XML articles with structured abstracts, DOI, PMC, and authors', () => {
    const xml = `<?xml version="1.0"?>
<PubmedArticleSet>
  <PubmedArticle>
    <MedlineCitation>
      <PMID>43100408</PMID>
      <Article>
        <Journal>
          <JournalIssue><PubDate><Year>2026</Year><Month>Nov</Month><Day>18</Day></PubDate></JournalIssue>
          <Title>Nature Medicine</Title>
        </Journal>
        <ArticleTitle>Targeted <i>EGFR</i> Therapy in Lung Cancer.</ArticleTitle>
        <Abstract>
          <AbstractText Label="BACKGROUND">Lung cancer remains a leading cause of mortality.</AbstractText>
          <AbstractText Label="RESULTS">Response rates improved significantly.</AbstractText>
        </Abstract>
        <AuthorList>
          <Author>
            <LastName>Chen</LastName>
            <ForeName>Mei</ForeName>
            <AffiliationInfo><Affiliation>Stanford University</Affiliation></AffiliationInfo>
          </Author>
        </AuthorList>
        <PublicationTypeList><PublicationType>Journal Article</PublicationType></PublicationTypeList>
      </Article>
      <MeshHeadingList><MeshHeading><DescriptorName>Lung Neoplasms</DescriptorName></MeshHeading></MeshHeadingList>
    </MedlineCitation>
    <PubmedData>
      <ArticleIdList>
        <ArticleId IdType="doi">10.1038/s41591-026-0001</ArticleId>
        <ArticleId IdType="pmc">PMC1234567</ArticleId>
      </ArticleIdList>
    </PubmedData>
  </PubmedArticle>
</PubmedArticleSet>`;
    const papers = parsePubMedXml(xml);
    expect(papers).toHaveLength(1);
    const p = papers[0]!;
    expect(p.id).toBe('pubmed:43100408');
    expect(p.source).toBe('pubmed');
    expect(p.title).toBe('Targeted EGFR Therapy in Lung Cancer');
    expect(p.abstract).toBe(
      'BACKGROUND: Lung cancer remains a leading cause of mortality. RESULTS: Response rates improved significantly.',
    );
    expect(p.authors).toEqual(['Mei Chen']);
    expect(p.institutions).toEqual(['Stanford University']);
    expect(p.date).toBe('2026-11-18');
    expect(p.doi).toBe('10.1038/s41591-026-0001');
    expect(p.isOpenAccess).toBe(true);
    expect(p.oaUrl).toBe('https://pmc.ncbi.nlm.nih.gov/articles/PMC1234567/');
    expect(p.publicationType).toBe('peer-reviewed');
  });
});

describe('Extra source normalizers', () => {
  it('encodes/decodes Crossref DOIs without slashes and strips JATS markup', () => {
    const id = encodeCrossrefId('10.1371/journal.pone.0159909');
    expect(id).toMatch(/^cr:[A-Za-z0-9_-]+$/);
    expect(decodeCrossrefId(id.slice(3))).toBe('10.1371/journal.pone.0159909');

    const p = normalizeCrossrefItem({
      DOI: '10.1038/s41586-024-00001',
      title: ['Deep Learning for Protein Design'],
      abstract: '<jats:title>Abstract</jats:title><jats:p>Novel protein folding model.</jats:p>',
      author: [{ given: 'Ada', family: 'Lovelace' }],
      'container-title': ['Nature'],
      type: 'journal-article',
      'is-referenced-by-count': 312,
      published: { 'date-parts': [[2024, 6, 12]] },
    });
    expect(p?.source).toBe('crossref');
    expect(p?.abstract).toBe('Novel protein folding model.');
    expect(p?.date).toBe('2024-06-12');
    expect(p?.citations).toBe(312);
    expect(p?.publicationType).toBe('peer-reviewed');
  });

  it('normalizes DOAJ, HAL, PLOS, Zenodo, ERIC, and OSF Preprints', () => {
    const doaj = normalizeDoajArticle({
      id: 'abc123def456',
      bibjson: {
        title: 'Open Access Feature Selection',
        abstract: 'A fast feature selection benchmark.',
        year: '2025',
        author: [{ name: 'Samira Khan' }],
        journal: { title: 'Journal of Open AI' },
        identifier: [{ type: 'doi', id: '10.1234/joai.2025.1' }],
        link: [{ content_type: 'PDF', url: 'https://example.org/paper.pdf' }],
      },
    });
    expect(doaj?.id).toBe('doaj:abc123def456');
    expect(doaj?.isOpenAccess).toBe(true);
    expect(doaj?.pdfUrl).toBe('https://example.org/paper.pdf');

    const hal = normalizeHalDoc({
      halId_s: 'hal-04123456',
      title_s: ['Quantum Error Mitigation'],
      abstract_s: ['Noise-resilient circuits for near-term quantum processors.'],
      authFullName_s: ['Jean Dupont'],
      producedDateY_i: 2024,
      fileMain_s: 'https://hal.science/hal-04123456/document',
      docType_s: 'UNDEFINED',
    });
    expect(hal?.id).toBe('hal:hal-04123456');
    expect(hal?.publicationType).toBe('preprint');
    expect(hal?.field).toBe('physics');

    const plos = normalizePlosDoc({
      id: '10.1371/journal.pone.0159909',
      title_display: 'Climate Refugia Mapping',
      abstract: ['Mapping climate change refugia across mountain ecosystems.'],
      author_display: ['Toni Morelli'],
      journal: 'PLOS ONE',
      publication_date: '2023-08-10T00:00:00Z',
    });
    expect(plos?.id).toBe('plos:journal.pone.0159909');
    expect(plos?.pdfUrl).toContain('10.1371%2Fjournal.pone.0159909');

    const zen = normalizeZenodoRecord({
      id: 7079003,
      doi: '10.5281/zenodo.7079003',
      metadata: {
        title: 'Graph Neural Networks for Molecules',
        description:
          '<p>Self-attention graph models for molecular affinity prediction in drug discovery.</p>',
        publication_date: '2023-09-14',
        access_right: 'open',
        creators: [{ name: 'Alex Kim' }],
        resource_type: { subtype: 'preprint', title: 'Preprint' },
      },
      files: [{ key: 'paper.pdf', links: { self: 'https://zenodo.org/files/paper.pdf' } }],
    });
    expect(zen?.id).toBe('zenodo:7079003');
    expect(zen?.pdfUrl).toBe('https://zenodo.org/files/paper.pdf');
    expect(zen?.publicationType).toBe('preprint');

    const eric = normalizeEricDoc({
      id: 'ED654321',
      title: 'Classroom AI Tutoring',
      description: 'Evaluating adaptive tutoring systems in secondary mathematics.',
      author: ['Maria Lopez'],
      publicationdateyear: 2024,
      e_fulltextauth: 1,
      peerreviewed: 'T',
    });
    expect(eric?.id).toBe('eric:ED654321');
    expect(eric?.pdfUrl).toBe('https://files.eric.ed.gov/fulltext/ED654321.pdf');

    const osf = normalizeOsfPreprint({
      id: 'dg8vw_v2',
      attributes: {
        title: 'Developmental Memory Learning',
        description: 'Comparing experiential and observational learning in children.',
        date_published: '2026-11-25T21:28:43Z',
      },
      links: { html: 'https://osf.io/preprints/psyarxiv/dg8vw_v2/' },
      embeds: {
        provider: { data: { attributes: { name: 'PsyArXiv' } } },
        contributors: {
          data: [{ embeds: { users: { data: { attributes: { full_name: 'Maria Woitow' } } } } }],
        },
      },
    });
    expect(osf?.id).toBe('osf:dg8vw_v2');
    expect(osf?.journal).toBe('PsyArXiv');
    expect(osf?.field).toBe('psychology');
    expect(osf?.authors).toEqual(['Maria Woitow']);
  });
});
