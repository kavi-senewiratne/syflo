/**
 * components/MindMap/ReviewCard.tsx
 *
 * The card of a review round (ADR-0020 F, mockup §06 + §11 B), shown under
 * the branch being tested: a quiz question the model made from the learner's
 * own question and the answer back then, a field to answer from memory, the
 * verdict, and the answer back then when the verdict was not right. The
 * learner's own words are no longer quoted under the question (Kavi,
 * 2026-12-16: "den Damals-Teil brauchen wir nicht"). The learner's own question is often a
 * dictated statement, so it cannot be the task (Kavi, 2026-12-06: "ich
 * verstehe gar nicht, was ich hier tun sollte"). The answer is judged
 * against the claims of the app's answer back then (claims-based verdict —
 * the spike of 2026-12-04 showed a one-shot judge accepted "Ja." and wrong
 * answers alike). While the question is being made (2–5 s on first open)
 * the card already stands there with the typing dots.
 */

import { useEffect, useRef, useState } from 'react';
import { Calendar, ArrowRight, Check, ChevronLeft, ChevronRight, CornerUpLeft, Lightbulb } from 'lucide-react';
import { prefersReducedMotion } from '../../jumpThread';
import { api } from '../../api';
import { useStrings } from '../../strings';
import { useAppLanguage } from '../../appLanguage';
import { InlineMarkdown } from '../ChatArea/InlineMarkdown';
import { CARD_ACTION_BTN } from '../ChatArea/cardActionButton';
import { AskField } from './AskField';
import { shortDate } from './learning';
import { shortAnswer } from '../../bookmark/shortAnswer';
import type { ReviewQuestion, ReviewResult } from '../../types';

/** §15 T3 beats: fold to the receipt, hold, slide out — then the next card. */
export const REVIEW_FOLD_MS = 200;
export const REVIEW_HOLD_MS = 500;
export const REVIEW_OUT_MS = 160;

interface Props {
  chatId: string;
  // Scheduled (or no question to ask): the round moves on.
  onNext: () => void;
  // "Answer back then" is the jump to its source (mockup-review-source.html
  // A, user 2026-12-17): the chat opens with the question parked at the top
  // and glowing — the coach cards' jump. Without it the quote is plain text.
  onJump?: (chatId: string, messageId: string) => void;
  // Switching cards by hand (mockup-round-nav.html C, user 2026-12-17):
  // "Back" to the card before (hidden on the first — an action that does
  // not apply is hidden, never disabled), "Skip" to the next without an
  // answer; after the answer "Next" takes Skip's place.
  onBack?: () => void;
  onSkip?: () => void;
}

// Quiet text buttons for moving between cards: gray, no border, next to the
// accent pill "Next" (mockup-round-nav.html C) — never a second accent pill.
const NAV_BTN = 'inline-flex items-center gap-1 px-1 py-0.5 text-[12px] text-gray-400 transition-colors hover:text-gray-600';

export function ReviewCard({ chatId, onNext, onJump, onBack, onSkip }: Props) {
  const STR = useStrings();
  const S = STR.learningMap;
  const language = useAppLanguage();
  const [question, setQuestion] = useState<ReviewQuestion | null | undefined>(undefined);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setQuestion(undefined);
    setResult(null);
    setError(null);
    api.getReviewQuestion(chatId)
      .then((q) => { if (alive) setQuestion(q); })
      .catch((err: Error) => { if (alive) { setQuestion(null); setError(err.message); } });
    return () => { alive = false; };
  }, [chatId]);

  // A branch without a question has nothing to test — skip it.
  useEffect(() => {
    if (question === null && !error) onNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question, error]);

  const answer = async (text: string) => {
    if (!question) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await api.answerReview(chatId, question.messageId, text));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // "Next" is a film (mockup-learning-map §15 T3, user 2026-12-14 "es gab
  // keinen Übergang"): the body folds to a one-line receipt with a check
  // (fold), holds, then the card slides 16 px left and fades (out) while the
  // next card rises under its node. Reduced motion: the next card at once.
  const [leaving, setLeaving] = useState<'fold' | 'out' | null>(null);
  const leaveTimersRef = useRef<number[]>([]);
  useEffect(() => () => { for (const t of leaveTimersRef.current) window.clearTimeout(t); }, []);
  const schedule = async (days: number) => {
    if (!result || leaving) return;
    try {
      await api.scheduleReview(chatId, days, result.verdict);
    } catch (err) {
      setError((err as Error).message);
      return;
    }
    if (prefersReducedMotion()) { onNext(); return; }
    setLeaving('fold');
    leaveTimersRef.current.push(
      window.setTimeout(() => setLeaving('out'), REVIEW_FOLD_MS + REVIEW_HOLD_MS),
      window.setTimeout(onNext, REVIEW_FOLD_MS + REVIEW_HOLD_MS + REVIEW_OUT_MS),
    );
  };

  // Nothing to test: the skip effect above moves on.
  if (question === null) return null;

  const verdictText = result
    ? result.verdict === 'right' ? S.verdictRight : result.verdict === 'partial' ? S.verdictPartial : S.verdictWrong
    : null;

  const backButton = (
    <button type="button" onClick={onBack} className={NAV_BTN} data-testid="review-back">
      <ChevronLeft size={11} />
      {S.back}
    </button>
  );

  return (
    <div
      className={`nodrag nopan syflo-map-pop syflo-coach-in flex w-[330px] flex-col gap-2.5 rounded-xl border p-3.5 text-[13px]${leaving === 'out' ? ' syflo-review-out' : ''}`}
      style={{ animationDelay: leaving ? undefined : '90ms' }}
      data-testid="review-card"
      data-loading={question === undefined ? 'true' : undefined}
      data-leaving={leaving ?? undefined}
    >
      {question === undefined ? (
        <div className="syflo-typing" aria-busy="true" aria-label={S.thinking} data-testid="review-loading">
          <span className="syflo-typing-dot" /><span className="syflo-typing-dot" /><span className="syflo-typing-dot" />
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
            <Calendar size={11} />
            <span>{question.generated ? S.fromYourQuestion(shortDate(question.date, language)) : S.yourQuestionFrom(shortDate(question.date, language))}</span>
          </div>
          {leaving && result && (
            <div className="syflo-content-in flex items-center gap-1.5 text-[12.5px] text-gray-700" data-testid="review-receipt">
              <Check size={12} className="shrink-0" />
              <span>{result.verdict === 'right' ? S.receiptRight : `${(verdictText ?? '').replace(/\.$/, '')} · ${S.receiptPattern}`}</span>
            </div>
          )}
          {!leaving && (<>
          <div className="font-semibold leading-snug" data-testid="review-question">
            <InlineMarkdown text={question.text} />
          </div>
          {!result && (
            <AskField placeholder={S.answerPlaceholder} onSend={answer} busy={busy} autoFocus testId="review-answer" />
          )}
          {!result && (onBack || onSkip) && (
            <div className="flex items-center">
              {onBack && backButton}
              {onSkip && (
                <button type="button" onClick={onSkip} className={`${NAV_BTN} ml-auto`} data-testid="review-skip">
                  {S.skip}
                  <ChevronRight size={11} />
                </button>
              )}
            </div>
          )}
          </>)}
        </>
      )}
      {error && <div className="text-[12px] text-red-600">{S.reviewFailed(error)}</div>}
      {result && !leaving && (
        <>
          <div className="text-[12.5px] leading-snug" data-testid="review-verdict" data-verdict={result.verdict}>
            <b className="font-semibold">{verdictText}</b>
            {result.missing ? ` ${S.alsoSaid(result.missing)}` : ''}
          </div>
          {/* Not right: the answer back then and the thinking pattern follow
              at once (user, 2026-12-14: "zeig die richtige Antwort mit dem
              richtigen Denkmuster"). No schedule pills — the interval is
              set silently; the learner never books a re-test. */}
          {result.verdict !== 'right' && question?.answer && (
            <div
              // The chat's clickable quote, one recipe (.syflo-quote-link in
              // index.css): at rest it reads as before, hover shows the wash
              // and the jump icon, Enter and Space jump. A click that ends a
              // text selection is not a jump — the learner was copying.
              className={`border-l-2 border-blue-600 py-0.5 pl-2.5 text-[12.5px] leading-snug text-gray-800${onJump ? ' syflo-quote-link' : ''}`}
              data-testid="review-shown"
              {...(onJump
                ? {
                    role: 'button',
                    tabIndex: 0,
                    'data-tip': STR.messageBubble.quoteJumpTitle,
                    'aria-label': STR.messageBubble.quoteJumpTitle,
                    onClick: (e: React.MouseEvent) => {
                      const sel = window.getSelection();
                      if (sel && !sel.isCollapsed) return;
                      e.stopPropagation();
                      onJump(chatId, question.messageId);
                    },
                    onKeyDown: (e: React.KeyboardEvent) => {
                      if (e.key !== 'Enter' && e.key !== ' ') return;
                      e.preventDefault();
                      e.stopPropagation();
                      onJump(chatId, question.messageId);
                    },
                  }
                : {})}
            >
              <div className="mb-0.5 flex items-center text-[11px] font-semibold text-gray-500">
                {S.answerBackThen}
                {onJump && <CornerUpLeft size={12} className="syflo-quote-link-icon ml-auto" aria-hidden />}
              </div>
              <InlineMarkdown text={shortAnswer(question.answer)} />
            </div>
          )}
          {result.verdict !== 'right' && question?.pattern && (
            <div className="flex items-start gap-1.5 text-[12.5px] leading-snug" data-testid="review-pattern">
              <Lightbulb size={13} className="mt-0.5 shrink-0 text-gray-500" />
              <span><b className="font-semibold">{S.thinkingPattern}</b> · {question.pattern}</span>
            </div>
          )}
          <div className="flex items-center">
            {onBack && backButton}
            <button type="button" className={`${CARD_ACTION_BTN} ml-auto`} onClick={() => schedule(result.intervalDays)} data-testid="review-next">
              <ArrowRight size={11} />
              {S.next}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
