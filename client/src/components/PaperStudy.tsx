import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Loader2,
  RotateCw,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { requestStudyDeck } from '../lib/api';
import type { Paper, StudyDeckResult } from '../types/paper';

export function PaperStudy({ paper, customFullText }: { paper: Paper; customFullText?: string }) {
  const [loading, setLoading] = useState(false);
  const [deck, setDeck] = useState<StudyDeckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});

  const generate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await requestStudyDeck(paper, customFullText);
      setDeck(res);
      setCardIdx(0);
      setFlipped(false);
      setAnswers({});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to generate study deck');
    } finally {
      setLoading(false);
    }
  };

  if (!deck && !loading) {
    return (
      <div className="space-y-3 rounded-xl border border-line bg-surface p-4 text-center">
        <GraduationCap className="mx-auto size-8 text-accent" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold">Exam &amp; Journal Club Prep</p>
          <p className="mt-1 text-xs text-muted">
            Generate flip flashcards and a quick multiple-choice quiz directly from this paper.
          </p>
        </div>
        {error && <p className="text-xs text-like">{error}</p>}
        <button
          onClick={() => void generate()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-bg hover:opacity-90"
        >
          <GraduationCap className="size-4" /> Generate Flashcards &amp; Quiz
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
        <Loader2 className="size-4 animate-spin" /> Creating flashcards &amp; quiz…
      </div>
    );
  }

  if (deck && !deck.available) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-surface p-4 text-xs leading-relaxed text-muted">
        <p className="mb-1 font-semibold text-fg">AI Study Deck requires an LLM key</p>
        <p>{deck.message}</p>
      </div>
    );
  }

  const cards = deck?.cards ?? [];
  const quiz = deck?.quiz ?? [];
  const card = cards[cardIdx];
  const score = quiz.filter((q, i) => answers[i] === q.answerIndex).length;
  const answeredCount = Object.keys(answers).length;

  return (
    <div className="space-y-5">
      {card && (
        <section aria-label="Flashcards" className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-muted">
            <span className="font-semibold text-fg">
              Flashcards ({cardIdx + 1}/{cards.length})
            </span>
            <span>Tap card to flip</span>
          </div>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="flex min-h-[136px] w-full flex-col justify-between rounded-xl border border-line bg-surface p-4 text-left transition-colors hover:border-accent"
          >
            <span className="text-[11px] font-bold uppercase tracking-wide text-accent">
              {flipped ? 'Answer' : 'Prompt'}
            </span>
            <p className="my-2 text-sm font-medium leading-relaxed">
              {flipped ? card.back : card.front}
            </p>
            <span className="inline-flex items-center gap-1 text-[11px] text-muted">
              <RotateCw className="size-3" /> {flipped ? 'Show prompt' : 'Reveal answer'}
            </span>
          </button>
          <div className="flex items-center justify-between">
            <button
              onClick={() => {
                setCardIdx((i) => Math.max(0, i - 1));
                setFlipped(false);
              }}
              disabled={cardIdx === 0}
              className="inline-flex items-center gap-1 rounded-lg bg-hover px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" /> Prev
            </button>
            <button
              onClick={() => {
                setCardIdx((i) => Math.min(cards.length - 1, i + 1));
                setFlipped(false);
              }}
              disabled={cardIdx >= cards.length - 1}
              className="inline-flex items-center gap-1 rounded-lg bg-hover px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
            >
              Next <ChevronRight className="size-3.5" />
            </button>
          </div>
        </section>
      )}

      {quiz.length > 0 && (
        <section aria-label="Quiz" className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">Quick Quiz</span>
            {answeredCount > 0 && (
              <span className="font-semibold text-accent">
                Score: {score}/{quiz.length}
              </span>
            )}
          </div>
          {quiz.map((q, qi) => {
            const picked = answers[qi];
            const revealed = picked !== undefined;
            return (
              <div key={qi} className="space-y-2 rounded-xl border border-line bg-surface p-3.5">
                <p className="text-xs font-semibold leading-snug">
                  {qi + 1}. {q.question}
                </p>
                <div className="space-y-1.5">
                  {q.options.map((opt, oi) => {
                    const isRight = oi === q.answerIndex;
                    const isPicked = picked === oi;
                    const cls = !revealed
                      ? 'border-line bg-bg hover:bg-hover'
                      : isRight
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : isPicked
                          ? 'border-red-500 bg-red-500/10 text-red-700 dark:text-red-300'
                          : 'border-line bg-bg opacity-60';
                    return (
                      <button
                        key={oi}
                        disabled={revealed}
                        onClick={() => setAnswers((a) => ({ ...a, [qi]: oi }))}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs ${cls}`}
                      >
                        <span>{opt}</span>
                        {revealed && isRight && <CheckCircle2 className="size-4 shrink-0" />}
                        {revealed && isPicked && !isRight && (
                          <XCircle className="size-4 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
                {revealed && q.explanation && (
                  <p className="pt-1 text-[11px] leading-relaxed text-muted">{q.explanation}</p>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
