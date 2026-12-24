import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { ReviewCard } from '../components/MindMap/ReviewCard';
import type { ReviewQuestion } from '../types';

const getReviewQuestion = vi.fn();
const answerReview = vi.fn();
const scheduleReview = vi.fn();
vi.mock('../api', () => ({
  api: {
    getReviewQuestion: (...a: unknown[]) => getReviewQuestion(...a),
    answerReview: (...a: unknown[]) => answerReview(...a),
    scheduleReview: (...a: unknown[]) => scheduleReview(...a),
  },
}));

const LONG = 'Und Übergang will hier heißt wie also die Umgebung sich ändert mit einer Eingabe. Die Eingabe ist eine Aktion.';
const generated: ReviewQuestion = {
  messageId: 'm1',
  text: 'Was beschreibt T(s′|s,a), und wofür stehen s, a und s′?',
  original: LONG,
  answer: 'T beschreibt die Übergangsfunktion der Umgebung: s ist der Zustand, a die Aktion, s′ der Folgezustand.',
  pattern: 'Frag, wer den nächsten Zustand bestimmt: die Umgebung, nicht der Agent.',
  date: '2026-11-29',
  generated: true,
};

beforeEach(() => {
  getReviewQuestion.mockReset();
  answerReview.mockReset();
  scheduleReview.mockReset();
});

describe('ReviewCard (mockup-learning-map §06 + §11 B)', () => {
  it('stands there with the typing dots while the question is being made', () => {
    getReviewQuestion.mockReturnValue(new Promise(() => {}));
    render(<ReviewCard chatId="c1" onNext={vi.fn()} />);
    const card = screen.getByTestId('review-card');
    expect(card).toHaveAttribute('data-loading', 'true');
    expect(card).toHaveClass('syflo-coach-in');
    expect(screen.getByTestId('review-loading')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByTestId('review-question')).toBeNull();
  });

  it('asks the model-made question without quoting the learner\'s words, and the field says "Your answer"', async () => {
    getReviewQuestion.mockResolvedValue(generated);
    render(<ReviewCard chatId="c1" onNext={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('review-question')).toBeInTheDocument());
    expect(getReviewQuestion).toHaveBeenCalledWith('c1');
    expect(screen.getByTestId('review-card')).not.toHaveAttribute('data-loading');
    expect(screen.getByTestId('review-question')).toHaveTextContent('Was beschreibt T(s′|s,a)');
    expect(screen.getByText(/From your question of/)).toBeInTheDocument();
    // No "back then" quote under the question (user, 2026-12-16).
    expect(screen.queryByTestId('review-original')).toBeNull();
    expect(screen.queryByText(/Back then:/)).toBeNull();
    expect(screen.getByTestId('review-answer-input')).toHaveAttribute('placeholder', 'Your answer …');
  });

  it('falls back to the learner\'s own words as the question when the model could not make one', async () => {
    getReviewQuestion.mockResolvedValue({ ...generated, text: LONG, generated: false });
    render(<ReviewCard chatId="c1" onNext={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('review-question')).toBeInTheDocument());
    expect(screen.getByText(/Your question from/)).toBeInTheDocument();
    expect(screen.queryByTestId('review-original')).toBeNull();
  });

  it('skips a branch without a question', async () => {
    getReviewQuestion.mockResolvedValue(null);
    const onNext = vi.fn();
    render(<ReviewCard chatId="c1" onNext={onNext} />);
    await waitFor(() => expect(onNext).toHaveBeenCalled());
    expect(screen.queryByTestId('review-card')).toBeNull();
  });

  it('judges the answer and schedules with the verdict\'s interval', async () => {
    getReviewQuestion.mockResolvedValue(generated);
    answerReview.mockResolvedValue({ verdict: 'partial', covered: 1, total: 2, missing: 'T ist ein Modell.', intervalDays: 3, claims: [] });
    scheduleReview.mockResolvedValue({});
    const onNext = vi.fn();
    render(<ReviewCard chatId="c1" onNext={onNext} />);
    await waitFor(() => expect(screen.getByTestId('review-answer-input')).toBeInTheDocument());
    fireEvent.change(screen.getByTestId('review-answer-input'), { target: { value: 'Die Übergangsfunktion der Umgebung.' } });
    await act(async () => { fireEvent.click(screen.getByTestId('review-answer-send')); });
    expect(answerReview).toHaveBeenCalledWith('c1', 'm1', 'Die Übergangsfunktion der Umgebung.');
    await waitFor(() => expect(screen.getByTestId('review-verdict')).toHaveAttribute('data-verdict', 'partial'));
    expect(screen.queryByTestId('review-answer-input')).toBeNull();
    // Not right: the answer back then and the thinking pattern show at once;
    // no schedule pills (user, 2026-12-14), one "Next".
    expect(screen.getByTestId('review-shown')).toHaveTextContent('Answer back then');
    expect(screen.getByTestId('review-pattern')).toHaveTextContent('Thinking pattern ·');
    expect(screen.queryByTestId('review-again')).toBeNull();
    expect(screen.getByTestId('review-next')).toHaveTextContent('Next');
    await act(async () => { fireEvent.click(screen.getByTestId('review-next')); });
    // §15 T3: the body folds to a receipt, the card slides out, THEN the next card.
    expect(screen.getByTestId('review-receipt')).toHaveTextContent('Half of it · Pattern noted');
    expect(screen.queryByTestId('review-next')).toBeNull();
    expect(onNext).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 720));
    expect(screen.getByTestId('review-card').className).toContain('syflo-review-out');
    await new Promise((r) => setTimeout(r, 200));
    expect(scheduleReview).toHaveBeenCalledWith('c1', 3, 'partial');
    expect(onNext).toHaveBeenCalled();
  });
});

describe('ReviewCard: "Answer back then" leads to the source (mockup-review-source A, 2026-12-17)', () => {
  const wrong = { verdict: 'wrong' as const, covered: 0, total: 2, missing: '', intervalDays: 1, claims: [] };
  const showQuote = async () => {
    await waitFor(() => expect(screen.getByTestId('review-answer-input')).toBeInTheDocument());
    fireEvent.change(screen.getByTestId('review-answer-input'), { target: { value: 'keine Ahnung' } });
    await act(async () => { fireEvent.click(screen.getByTestId('review-answer-send')); });
    await waitFor(() => expect(screen.getByTestId('review-shown')).toBeInTheDocument());
    return screen.getByTestId('review-shown');
  };

  it('is the chat\'s clickable quote: click, Enter and Space jump to the question', async () => {
    getReviewQuestion.mockResolvedValue(generated);
    answerReview.mockResolvedValue(wrong);
    scheduleReview.mockResolvedValue({});
    const onJump = vi.fn();
    render(<ReviewCard chatId="c1" onNext={vi.fn()} onJump={onJump} />);
    const quote = await showQuote();
    expect(quote).toHaveClass('syflo-quote-link');
    expect(quote).toHaveAttribute('role', 'button');
    expect(quote).toHaveAttribute('data-tip', 'Go to the source of this quote');
    expect(quote.querySelector('svg.syflo-quote-link-icon')).not.toBeNull();
    fireEvent.click(quote);
    fireEvent.keyDown(quote, { key: 'Enter' });
    fireEvent.keyDown(quote, { key: ' ' });
    fireEvent.keyDown(quote, { key: 'a' });
    expect(onJump).toHaveBeenCalledTimes(3);
    expect(onJump).toHaveBeenCalledWith('c1', 'm1');
  });

  it('without a jump the quote is plain text', async () => {
    getReviewQuestion.mockResolvedValue(generated);
    answerReview.mockResolvedValue(wrong);
    scheduleReview.mockResolvedValue({});
    render(<ReviewCard chatId="c1" onNext={vi.fn()} />);
    const quote = await showQuote();
    expect(quote).not.toHaveClass('syflo-quote-link');
    expect(quote).not.toHaveAttribute('role');
    expect(quote.querySelector('svg.syflo-quote-link-icon')).toBeNull();
  });
});

describe('ReviewCard: switching cards by hand (mockup-round-nav C, 2026-12-17)', () => {
  it('shows Skip before the answer and Back only when given; Next replaces Skip after the answer', async () => {
    getReviewQuestion.mockResolvedValue(generated);
    answerReview.mockResolvedValue({ verdict: 'right', covered: 2, total: 2, missing: '', intervalDays: 3, claims: [] });
    scheduleReview.mockResolvedValue({});
    const onBack = vi.fn(); const onSkip = vi.fn();
    render(<ReviewCard chatId="c1" onNext={vi.fn()} onBack={onBack} onSkip={onSkip} />);
    await waitFor(() => expect(screen.getByTestId('review-answer-input')).toBeInTheDocument());
    expect(screen.getByTestId('review-back')).toHaveTextContent('Back');
    expect(screen.getByTestId('review-skip')).toHaveTextContent('Skip');
    expect(screen.getByTestId('review-skip')).not.toHaveClass('bg-blue-50');
    fireEvent.click(screen.getByTestId('review-back'));
    fireEvent.click(screen.getByTestId('review-skip'));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onSkip).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByTestId('review-answer-input'), { target: { value: 'Die Übergangsfunktion.' } });
    await act(async () => { fireEvent.click(screen.getByTestId('review-answer-send')); });
    await waitFor(() => expect(screen.getByTestId('review-verdict')).toBeInTheDocument());
    expect(screen.queryByTestId('review-skip')).toBeNull();
    expect(screen.getByTestId('review-back')).toBeInTheDocument();
    expect(screen.getByTestId('review-next')).toBeInTheDocument();
  });

  it('first card: no Back; without handlers: no row at all', async () => {
    getReviewQuestion.mockResolvedValue(generated);
    const { unmount } = render(<ReviewCard chatId="c1" onNext={vi.fn()} onSkip={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('review-skip')).toBeInTheDocument());
    expect(screen.queryByTestId('review-back')).toBeNull();
    unmount();
    render(<ReviewCard chatId="c1" onNext={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('review-answer-input')).toBeInTheDocument());
    expect(screen.queryByTestId('review-skip')).toBeNull();
    expect(screen.queryByTestId('review-back')).toBeNull();
  });
});
