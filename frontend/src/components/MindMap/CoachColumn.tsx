/**
 * components/MindMap/CoachColumn.tsx
 *
 * The Lern-Coach (ADR-0020 B, mockup §02): a chat about the learner's own
 * learning — its context is their questions and the findings of the tree,
 * never the paper. Three fixed chips over the field; every answer has one
 * anatomy: a sentence, cards with evidence from the learner's own questions
 * (a click jumps to that question), a sentence, a pill. Answers are stored
 * per tree: clicking a chip that already has an answer scrolls to it, no
 * model call; "Ask again" in its meta line asks afresh.
 *
 * It wears the chat's own anatomy (mockup §09 A, 2026-12-06): the gray
 * question bubble, answers as running text at 15 px, the composer pill with
 * the accent send circle. While the model works the chat's typing dots show;
 * a fresh answer arrives piece by piece — meta line, sentence, cards,
 * sentence, pills — 90 ms apart (§10 B), stored answers just stand there.
 */

import { useEffect, useRef, useState } from 'react';
import { Check, Clock, GraduationCap, GitBranch, Info, ListChecks, MessageSquare, RefreshCw, X } from 'lucide-react';
import { useStrings } from '../../strings';
import { prefersReducedMotion } from '../../jumpThread';
import { useAppLanguage } from '../../appLanguage';
import { InlineMarkdown } from '../ChatArea/InlineMarkdown';
import { CARD_ACTION_BTN } from '../ChatArea/cardActionButton';
import { usePaneResize } from '../../hooks/usePaneResize';
import { AskField } from './AskField';
import { CHIP } from './MapHeader';
import { shortDate } from './learning';
import type { CoachAnswer, CoachCard, CoachKind, CoachMessage } from '../../types';

interface Props {
  messages: CoachMessage[];
  questionCount: number;
  branchCount: number;
  busy: boolean;
  error: string | null;
  onAsk: (kind: CoachKind, question?: string) => void;
  onJump: (chatId: string, messageId?: string | null) => void;
  onQuizNow: () => void;
  onClose: () => void;
}

const COACH_PANE_DEFAULT = 320; // w-80, the width the column had before it became draggable
const COACH_PANE_MIN = 256;
const COACH_PANE_MAX = 512;

const CHIPS: { kind: Exclude<CoachKind, 'free'>; key: 'chipUnsure' | 'chipPatterns' | 'chipTips' }[] = [
  { kind: 'unsure', key: 'chipUnsure' },
  { kind: 'patterns', key: 'chipPatterns' },
  { kind: 'tips', key: 'chipTips' },
];

export function CoachColumn({
  messages, questionCount, branchCount, busy, error, onAsk, onJump, onQuizNow, onClose,
}: Props) {
  const S = useStrings().learningMap;
  const language = useAppLanguage();
  const bodyRef = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState<string | null>(null);
  // Messages present at mount are stored history; anything that appears
  // later arrived while the column was open and slides in (§10 B).
  const [seenAtMount] = useState(() => new Set(messages.map((m) => m.id)));
  const fresh = (id: string) => !seenAtMount.has(id);
  // "Test knowledge" only under the FIRST answer (mockup §18 C, user
  // 2026-12-15: "muss ich nicht immer Wissen testen sehen"): the model names
  // a branch "worth revisiting" in nearly every answer, so the pill hung
  // under all of them. Later answers carry branch pills only.
  const firstAnswerId = messages.find((m) => m.role === 'assistant')?.id ?? null;
  // The column's width is the learner's (mockup §18, "wie bei einem normalen
  // Chat"): the chat column's own divider recipe (App.tsx chat-pane-resizer,
  // usePaneResize) at the column's left edge, 16–32 rem, stored per app.
  const [width, resize] = usePaneResize({
    storageKey: 'syflo.coachPaneWidth',
    fallback: COACH_PANE_DEFAULT,
    min: COACH_PANE_MIN,
    max: COACH_PANE_MAX,
    startDrag: (e, w) => ({ startX: e.clientX, startWidth: w }),
    // The column sits at the right edge: dragging left widens it by the delta.
    nextValue: (e, start) => start.startWidth + (start.startX - e.clientX),
  });
  // The n-th piece of a fresh answer waits n × 90 ms (mockup §10 B).
  const piece = (isFresh: boolean, n: number) =>
    isFresh ? { className: 'syflo-coach-in', style: { animationDelay: `${n * 90}ms` } } : { className: '', style: undefined };

  // The latest stored answer per chip — the chip wears a check for it.
  const latestByKind: Partial<Record<CoachKind, CoachMessage>> = {};
  messages.forEach((m) => { if (m.role === 'assistant' && m.kind) latestByKind[m.kind] = m; });

  // New rows scroll into view like a chat — the typing dots to the bottom, a
  // fresh answer so that its question stands at the top of the column and the
  // pieces appear downward from there (scrolling to the bottom showed only
  // the pills arriving, Playwright 2026-12-06).
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const last = messages[messages.length - 1];
    if (!busy && last && last.role === 'assistant' && fresh(last.id)) {
      const i = messages.length - 1;
      const anchorId = i > 0 && messages[i - 1].role === 'user' ? messages[i - 1].id : last.id;
      const target = el.querySelector<HTMLElement>(`[data-coach-id="${anchorId}"]`);
      if (target) { el.scrollTop = target.offsetTop - el.offsetTop - 12; return; }
    }
    el.scrollTop = el.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, busy]);

  // A chip with a stored answer goes to its QUESTION, parked below the top
  // edge, and the question bubble glows once it stands there — the chat's
  // own jump (ChatArea jumpToMessage; user 2026-12-14: "ich sollte zur Frage
  // gehen und die Frageblase sollte aufglühen, wie bei dem normalen Chat").
  // Scrolling to the answer and tinting it showed the learner the wrong row.
  const settleRafRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (settleRafRef.current !== null) cancelAnimationFrame(settleRafRef.current);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
  }, []);
  const chipClick = (kind: Exclude<CoachKind, 'free'>) => {
    const stored = latestByKind[kind];
    if (!stored) { onAsk(kind); return; }
    const el = bodyRef.current;
    const i = messages.findIndex((m) => m.id === stored.id);
    const question = i > 0 && messages[i - 1].role === 'user' ? messages[i - 1] : null;
    const targetId = question ? question.id : stored.id;
    const target = el?.querySelector<HTMLElement>(`[data-coach-id="${targetId}"]`) ?? null;
    if (!el || !target) return;
    const top = target.offsetTop - el.offsetTop - 12;
    if (typeof el.scrollTo === 'function') el.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    else el.scrollTop = top;
    // Glow only after the scroll settled with the bubble in view (three quiet
    // frames; a column without layout, as in jsdom, counts as in view).
    const inView = () => {
      const c = el.getBoundingClientRect();
      if (c.height === 0) return true;
      const t = target.getBoundingClientRect();
      return t.bottom > c.top && t.top < c.bottom;
    };
    if (settleRafRef.current !== null) cancelAnimationFrame(settleRafRef.current);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    setFlash(null);
    const startedAt = performance.now();
    let lastTop = el.scrollTop;
    let stable = 0;
    const tick = () => {
      if (el.scrollTop === lastTop) stable++; else { stable = 0; lastTop = el.scrollTop; }
      if ((stable >= 3 && inView()) || performance.now() - startedAt > 2500) {
        settleRafRef.current = null;
        setFlash(targetId);
        flashTimerRef.current = window.setTimeout(() => setFlash(null), 1350);
        return;
      }
      settleRafRef.current = requestAnimationFrame(tick);
    };
    settleRafRef.current = requestAnimationFrame(tick);
  };

  const card = (c: CoachCard, i: number) => {
    const target = c.quote ?? c.evidence?.[0] ?? null;
    const jump = () => {
      if (target) onJump(target.chatId, target.messageId);
      else if (c.chatId) onJump(c.chatId);
    };
    return (
      <button
        key={i}
        type="button"
        onClick={jump}
        className="w-full rounded-lg border border-gray-200 px-3 py-2 text-left hover:bg-gray-50"
        data-testid="coach-card"
      >
        <div className="text-[13px] font-medium"><InlineMarkdown text={c.title} /></div>
        {c.sub && <div className="mt-0.5 text-[11px] text-gray-500"><InlineMarkdown text={c.sub} /></div>}
        {c.action && <div className="mt-0.5 text-[11px] text-gray-700">{c.action}</div>}
        {(c.quote || (c.evidence && c.evidence.length > 0) || c.quote === null) && (
          <div className="mt-1 flex items-start gap-1.5 text-[11px] text-gray-700">
            <MessageSquare size={11} className="mt-0.5 shrink-0" />
            <span>
              {S.yourQuestions}{' '}
              {target
                ? S.quoteFrom(target.text.length > 90 ? `${target.text.slice(0, 90).trimEnd()}…` : target.text, shortDate(target.date, language))
                : S.noQuestions}
            </span>
          </div>
        )}
      </button>
    );
  };

  const answerBlock = (m: CoachMessage) => {
    const a = (typeof m.content === 'string' ? { intro: m.content } : m.content) as CoachAnswer;
    const actions = a.actions ?? [];
    const isFresh = fresh(m.id);
    const p0 = piece(isFresh, 0); const p1 = piece(isFresh, 1); const p2 = piece(isFresh, 2); const p3 = piece(isFresh, 3); const p4 = piece(isFresh, 4);
    return (
      <div
        key={m.id}
        className="text-[15px] leading-[1.65] text-gray-900 rounded-lg"
        data-testid="coach-answer"
        data-coach-id={m.id}
        data-kind={m.kind ?? 'free'}
        data-fresh={isFresh ? 'true' : undefined}
      >
        <div className={`flex items-center gap-1.5 text-[11px] text-gray-500 ${p0.className}`} style={p0.style}>
          <Clock size={11} />
          <span>{S.answerFrom(shortDate(m.created_at, language))}</span>
          {m.kind && m.kind !== 'free' && (
            <>
              <span className="mx-1">·</span>
              <button type="button" onClick={() => onAsk(m.kind as CoachKind)} className="inline-flex items-center gap-1 hover:text-gray-700" data-testid="coach-ask-again">
                <RefreshCw size={11} />
                {S.askAgain}
              </button>
            </>
          )}
        </div>
        {a.intro && <p className={`mt-2 ${p1.className}`} style={p1.style}><InlineMarkdown text={a.intro} /></p>}
        {a.cards && a.cards.length > 0 && <div className={`mt-2 flex flex-col gap-1.5 ${p2.className}`} style={p2.style}>{a.cards.map(card)}</div>}
        {a.outro && <p className={`mt-3 ${p3.className}`} style={p3.style}><InlineMarkdown text={a.outro} /></p>}
        <div className={`mt-2 flex flex-wrap gap-1.5 ${p4.className}`} style={p4.style}>
          {/* One "test now" pill per answer, however many branches the model
              named: the round itself walks the due branches. */}
          {m.id === firstAnswerId && actions.some((act) => act.kind === 'quiz') && (
            <button type="button" className={CARD_ACTION_BTN} onClick={onQuizNow} data-testid="coach-quiz-now">
              <ListChecks size={11} />{S.test}
            </button>
          )}
          {actions.map((act, i) => {
            if (act.kind === 'branch' && act.chatId) {
              return (
                <button key={i} type="button" className={CARD_ACTION_BTN} onClick={() => onJump(act.chatId as string)}>
                  <GitBranch size={11} />{act.label || S.openBranch}
                </button>
              );
            }
            return null;
          })}
        </div>
      </div>
    );
  };

  return (
    <>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={S.resizeCoachColumn}
        data-testid="coach-pane-resizer"
        {...resize}
        className="w-1.5 shrink-0 cursor-col-resize bg-gray-200 hover:bg-blue-300 active:bg-blue-400 transition-colors"
      />
    <aside
      className="flex shrink-0 flex-col border-l border-gray-200 bg-white"
      style={{ width }}
      data-focus-region="coach"
      data-testid="coach-column"
    >
      <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold"><GraduationCap size={15} />{S.coach}</div>
        <button
          type="button"
          onClick={onClose}
          aria-label={S.closeCoach}
          data-tip={S.closeCoach}
          data-tip-below=""
          className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          data-testid="coach-close"
        >
          <X size={15} />
        </button>
      </div>
      <div ref={bodyRef} className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 text-[15px]">
        <div className="flex items-start gap-1.5 text-[12px] text-gray-500">
          <Info size={13} className="mt-0.5 shrink-0" />
          <span>{S.coachHint(questionCount, branchCount)}</span>
        </div>
        {messages.map((m) =>
          m.role === 'user' ? (
            // The chat's question bubble (MessageBubble.tsx): gray-100, 2 rem,
            // 15 px — one recipe for both chats (user decision 2026-12-06).
            <div
              key={m.id}
              className={`self-end max-w-[85%] bg-gray-100 text-gray-900 select-text ${fresh(m.id) ? 'syflo-coach-in' : ''} ${flash === m.id ? 'syflo-hl-flash' : ''}`}
              style={{
                borderRadius: '2rem', padding: '0.75rem 1.125rem', lineHeight: 1.65, fontSize: '15px',
                // The chat's jump glow in the theme's accent (index.css).
                ...(flash === m.id ? ({ '--flash-color': 'var(--color-blue-600, #2563EB)' } as React.CSSProperties) : null),
              }}
              data-coach-id={m.id}
              data-flash={flash === m.id ? 'true' : undefined}
              data-testid="coach-user"
            >
              {typeof m.content === 'string' ? m.content : ''}
            </div>
          ) : answerBlock(m),
        )}
        {/* The chat's typing dots, not a status line (TASTE §2). */}
        {busy && (
          <div className="syflo-typing" aria-busy="true" aria-label={S.thinking} data-testid="coach-thinking">
            <span className="syflo-typing-dot" />
            <span className="syflo-typing-dot" />
            <span className="syflo-typing-dot" />
          </div>
        )}
        {error && <div className="text-[12px] text-red-600">{S.coachFailed(error)}</div>}
      </div>
      <div className="flex flex-col gap-2 border-t border-gray-100 px-3 pb-3 pt-2.5">
        <div className="flex flex-wrap gap-1.5">
          {CHIPS.map(({ kind, key }) => {
            const has = Boolean(latestByKind[kind]);
            return (
              <button
                key={kind}
                type="button"
                onClick={() => chipClick(kind)}
                className={CHIP(has)}
                data-testid={`coach-chip-${kind}`}
                data-answered={has ? 'true' : undefined}
              >
                {has && <Check size={10} />}
                {S[key]}
              </button>
            );
          })}
        </div>
        <AskField placeholder={S.composerPlaceholder} onSend={(text) => onAsk('free', text)} busy={busy} testId="coach-composer" look="chat" />
      </div>
    </aside>
    </>
  );
}
