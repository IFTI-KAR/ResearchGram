import { Loader2, SendHorizontal, Sparkles, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { streamPaperChat, type ChatTurn } from '../lib/api';
import type { Paper } from '../types/paper';
import { ChatMarkdown } from './ChatMarkdown';

const SUGGESTED = [
  'What method did they use?',
  'What are the main limitations?',
  'Explain the headline result in plain English.',
  'What datasets or experiments were used?',
];

export function PaperChat({ paper, customFullText }: { paper: Paper; customFullText?: string }) {
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [usedFullText, setUsedFullText] = useState<boolean | null>(null);
  const [fullTextSource, setFullTextSource] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, streaming]);

  const ask = async (prompt: string) => {
    const clean = prompt.trim();
    if (!clean || streaming) return;
    setInput('');
    setNotice(null);
    const nextHistory: ChatTurn[] = [...messages, { role: 'user', content: clean }];
    setMessages([...nextHistory, { role: 'assistant', content: '' }]);
    setStreaming(true);

    const ac = new AbortController();
    abortRef.current = ac;

    try {
      await streamPaperChat(
        paper,
        nextHistory,
        {
          onMeta: (m) => {
            setUsedFullText(m.usedFullText);
            setFullTextSource(m.fullTextSource);
          },
          onUnavailable: (msg) => {
            setNotice(msg);
            setMessages(nextHistory);
          },
          onDelta: (chunk) => {
            setMessages((prev) => {
              const copy = [...prev];
              const last = copy[copy.length - 1];
              if (last?.role === 'assistant') {
                copy[copy.length - 1] = { ...last, content: last.content + chunk };
              }
              return copy;
            });
          },
        },
        ac.signal,
        customFullText,
      );
    } catch (e) {
      if (!ac.signal.aborted) {
        setNotice(e instanceof Error ? e.message : 'Chat failed');
        setMessages(nextHistory);
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
          <span>
            {usedFullText === true
              ? `Grounded in full paper${fullTextSource ? ` (${fullTextSource})` : ''} + abstract`
              : customFullText
                ? 'Ready with uploaded full paper + abstract'
                : 'Auto-loads open-access full paper (arXiv / PMC / PDF) + abstract'}
          </span>
        </div>
        {messages.length > 0 && (
          <button
            onClick={() => {
              abortRef.current?.abort();
              setMessages([]);
              setNotice(null);
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-fg"
          >
            <Trash2 className="size-3.5" /> Clear
          </button>
        )}
      </div>

      {messages.length === 0 && (
        <div className="space-y-2 rounded-xl border border-line bg-surface p-3.5">
          <p className="text-xs font-semibold text-muted">Suggested questions</p>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED.map((q) => (
              <button
                key={q}
                onClick={() => void ask(q)}
                className="rounded-full border border-line bg-bg px-3 py-1.5 text-left text-xs font-medium hover:bg-hover"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {messages.length > 0 && (
        <div className="max-h-[48dvh] space-y-3 overflow-y-auto rounded-xl border border-line bg-surface p-3 md:max-h-[420px]">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`rounded-2xl px-3.5 py-2.5 ${
                  m.role === 'user'
                    ? 'max-w-[85%] whitespace-pre-wrap bg-accent text-sm leading-relaxed text-bg'
                    : 'w-full max-w-[96%] overflow-hidden border border-line bg-bg text-fg'
                }`}
              >
                {!m.content ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <Loader2 className="size-3.5 animate-spin" /> Thinking…
                  </span>
                ) : m.role === 'assistant' ? (
                  <ChatMarkdown content={m.content} />
                ) : (
                  m.content
                )}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-lg border border-dashed border-line bg-surface p-3 text-xs text-muted"
        >
          {notice}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
        className="flex items-center gap-2"
      >
        <input
          id={`chat-input-${paper.id}`}
          name="paperQuestion"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask anything about this paper…"
          aria-label="Ask a question about this paper"
          className="min-w-0 flex-1 rounded-full border border-line bg-surface px-4 py-2 text-sm outline-none placeholder:text-muted focus:border-accent"
        />
        {streaming ? (
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            aria-label="Stop response"
            className="rounded-full bg-like p-2.5 text-white"
          >
            <Square className="size-4 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            aria-label="Send question"
            className="rounded-full bg-accent p-2.5 text-bg disabled:opacity-40"
          >
            <SendHorizontal className="size-4" />
          </button>
        )}
      </form>
    </div>
  );
}
