import { useQuery } from '@tanstack/react-query';
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';
import { ExternalLink, Loader2, Network, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchCitationGraph } from '../lib/api';
import { formatNumber, paperPath } from '../lib/format';
import type { GraphNode, Paper } from '../types/paper';

interface SimNode extends SimulationNodeDatum {
  data: GraphNode;
  r: number;
}
interface SimLink extends SimulationLinkDatum<SimNode> {
  kind: 'reference' | 'citing' | 'similar';
}

const KIND_COLOR: Record<GraphNode['kind'], string> = {
  center: '#d62976',
  reference: '#f59e0b',
  citing: '#10b981',
  similar: '#3b82f6',
};

const WIDTH = 520;
const HEIGHT = 320;

function computeLayout(
  center: GraphNode,
  references: GraphNode[],
  citedBy: GraphNode[],
  similar: GraphNode[],
) {
  const all: GraphNode[] = [center, ...references, ...citedBy, ...similar];
  const nodes: SimNode[] = all.map((data, idx) => ({
    data,
    r:
      data.kind === 'center'
        ? 16
        : Math.max(7, Math.min(13, 6 + Math.log10((data.citations || 0) + 1) * 2.2)),
    x:
      data.kind === 'center'
        ? WIDTH / 2
        : data.kind === 'reference'
          ? WIDTH * 0.24
          : data.kind === 'citing'
            ? WIDTH * 0.76
            : WIDTH / 2 + Math.cos(idx) * 120,
    y: HEIGHT / 2 + Math.sin(idx * 1.4) * 90,
    fx: data.kind === 'center' ? WIDTH / 2 : undefined,
    fy: data.kind === 'center' ? HEIGHT / 2 : undefined,
  }));

  const links: SimLink[] = nodes.slice(1).map((n) => ({
    source: nodes[0]!,
    target: n,
    kind: n.data.kind as 'reference' | 'citing' | 'similar',
  }));

  const sim = forceSimulation<SimNode>(nodes)
    .force(
      'link',
      forceLink<SimNode, SimLink>(links)
        .distance((l) => (l.kind === 'similar' ? 115 : 100))
        .strength(0.75),
    )
    .force('charge', forceManyBody().strength(-190))
    .force('center', forceCenter(WIDTH / 2, HEIGHT / 2))
    .force(
      'collide',
      forceCollide<SimNode>((d) => d.r + 7),
    )
    .stop();

  for (let i = 0; i < 160; i++) sim.tick();

  return {
    nodes: nodes.map((n) => ({
      data: n.data,
      r: n.r,
      x: Math.max(22, Math.min(WIDTH - 22, n.x ?? WIDTH / 2)),
      y: Math.max(22, Math.min(HEIGHT - 22, n.y ?? HEIGHT / 2)),
    })),
    links: links.map((l) => {
      const s = l.source as SimNode;
      const t = l.target as SimNode;
      return {
        x1: Math.max(22, Math.min(WIDTH - 22, s.x ?? WIDTH / 2)),
        y1: Math.max(22, Math.min(HEIGHT - 22, s.y ?? HEIGHT / 2)),
        x2: Math.max(22, Math.min(WIDTH - 22, t.x ?? WIDTH / 2)),
        y2: Math.max(22, Math.min(HEIGHT - 22, t.y ?? HEIGHT / 2)),
        kind: l.kind,
      };
    }),
  };
}

export function CitationGraphPanel({ paper }: { paper: Paper }) {
  const q = useQuery({
    queryKey: ['graph', paper.id],
    queryFn: ({ signal }) => fetchCitationGraph(paper.id, signal),
    staleTime: 30 * 60_000,
    retry: 0,
  });
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [zoom, setZoom] = useState(1);
  const [listTab, setListTab] = useState<'citedBy' | 'references' | 'similar'>('citedBy');

  const layout = useMemo(() => {
    if (!q.data) return null;
    return computeLayout(q.data.center, q.data.references, q.data.citedBy, q.data.similar);
  }, [q.data]);

  if (q.isPending) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
        <Loader2 className="size-4 animate-spin" /> Building citation map from OpenAlex…
      </div>
    );
  }
  if (q.isError || !q.data || !layout) {
    return (
      <p className="py-8 text-center text-xs text-muted">
        Citation graph unavailable for this paper right now.
      </p>
    );
  }

  const { references, citedBy, similar } = q.data;
  const totalConnected = references.length + citedBy.length + similar.length;
  const activeNode = selected ?? q.data.center;
  const activeList =
    listTab === 'citedBy' ? citedBy : listTab === 'references' ? references : similar;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          {(
            [
              ['center', 'This paper'],
              ['reference', `References (${references.length})`],
              ['citing', `Cited by (${citedBy.length})`],
              ['similar', `Similar (${similar.length})`],
            ] as const
          ).map(([k, lbl]) => (
            <span key={k} className="inline-flex items-center gap-1 text-muted">
              <span className="size-2.5 rounded-full" style={{ background: KIND_COLOR[k] }} />
              {lbl}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
            className="rounded p-1 hover:bg-hover"
          >
            <ZoomOut className="size-3.5" />
          </button>
          <button
            aria-label="Reset zoom"
            onClick={() => setZoom(1)}
            className="rounded p-1 hover:bg-hover"
          >
            <RotateCcw className="size-3.5" />
          </button>
          <button
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
            className="rounded p-1 hover:bg-hover"
          >
            <ZoomIn className="size-3.5" />
          </button>
        </div>
      </div>

      {totalConnected === 0 ? (
        <div className="rounded-xl border border-line bg-surface p-6 text-center text-xs text-muted">
          <Network className="mx-auto mb-2 size-6 opacity-60" />
          OpenAlex has not indexed references or citations for this preprint yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="h-[260px] w-full select-none"
            role="img"
            aria-label={`Citation graph with ${totalConnected} connected papers`}
          >
            <g
              transform={`translate(${WIDTH / 2}, ${HEIGHT / 2}) scale(${zoom}) translate(${-WIDTH / 2}, ${-HEIGHT / 2})`}
            >
              {layout.links.map((l, i) => (
                <line
                  key={i}
                  x1={l.x1}
                  y1={l.y1}
                  x2={l.x2}
                  y2={l.y2}
                  stroke={KIND_COLOR[l.kind]}
                  strokeOpacity={0.35}
                  strokeWidth={1.4}
                />
              ))}
              {layout.nodes.map((n) => {
                const isSelected = activeNode.id === n.data.id;
                return (
                  <g
                    key={n.data.id}
                    transform={`translate(${n.x}, ${n.y})`}
                    onClick={() => setSelected(n.data)}
                    onMouseEnter={() => setSelected(n.data)}
                    className="cursor-pointer"
                  >
                    <circle r={Math.max(18, n.r + 6)} fill="transparent" />
                    <circle
                      r={n.r + (isSelected ? 2 : 0)}
                      fill={KIND_COLOR[n.data.kind]}
                      stroke="var(--bg)"
                      strokeWidth={isSelected ? 2.5 : 1.5}
                    />
                    <title>
                      {n.data.title} ({n.data.year ?? 'n.d.'}) · {n.data.citations} citations
                    </title>
                  </g>
                );
              })}
            </g>
          </svg>

          <div className="border-t border-line bg-bg px-3.5 py-2.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="line-clamp-2 font-semibold">{activeNode.title}</p>
                <p className="mt-0.5 text-muted">
                  {activeNode.authors[0] ? `${activeNode.authors[0]} · ` : ''}
                  {activeNode.year ?? 'n.d.'} · {formatNumber(activeNode.citations)} citations
                </p>
              </div>
              {activeNode.id !== paper.id && (
                <Link
                  to={paperPath(activeNode.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-accent px-2.5 py-1 font-semibold text-bg hover:opacity-90"
                >
                  Open <ExternalLink className="size-3" />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div
          role="tablist"
          aria-label="Connected papers"
          className="no-scrollbar flex gap-1.5 overflow-x-auto"
        >
          {(
            [
              ['citedBy', `Cited by (${citedBy.length})`],
              ['references', `References (${references.length})`],
              ['similar', `Similar (${similar.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={listTab === id}
              onClick={() => setListTab(id)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                listTab === id ? 'bg-fg text-bg' : 'bg-hover text-muted hover:text-fg'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeList.length === 0 ? (
          <p className="py-3 text-xs text-muted">No items in this list.</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {activeList.map((n) => (
              <li key={n.id}>
                <Link to={paperPath(n.id)} className="block px-3 py-2 text-xs hover:bg-hover">
                  <p className="line-clamp-2 font-semibold">{n.title}</p>
                  <p className="mt-0.5 text-muted">
                    {n.authors[0] ?? 'Unknown'} · {n.journal} · {n.year ?? 'n.d.'} ·{' '}
                    {formatNumber(n.citations)} citations
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
