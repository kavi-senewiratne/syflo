import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MapHeader } from '../components/MindMap/MapHeader';
import { CoachColumn } from '../components/MindMap/CoachColumn';
import type { CoachMessage, HighlightLabels } from '../types';

const labels: HighlightLabels = { yellow: 'Unclear', green: 'Agree', blue: 'Definition', pink: 'Idea', orange: 'Disagree' };
const counts = { yellow: 8, green: 0, blue: 6, pink: 2, orange: 0, total: 16 };

function header(over: Partial<React.ComponentProps<typeof MapHeader>> = {}) {
  const props: React.ComponentProps<typeof MapHeader> = {
    labels, counts, selected: new Set(), onToggleKind: vi.fn(), onClearKinds: vi.fn(),
    linksOn: false, linksFixed: 1, linksFresh: 0, onToggleLinks: vi.fn(), onPropose: vi.fn(), proposing: false, noProposals: false,
    dueCount: 5, round: null, canTest: true, onStartRound: vi.fn(), onEndRound: vi.fn(),
    coachOpen: false, onToggleCoach: vi.fn(),
    ...over,
  };
  render(<MapHeader {...props} />);
  return props;
}

describe('MapHeader (mockup-learning-map §08 A)', () => {
  it('keeps the highlight kinds inside the marks menu and lists only kinds that exist', () => {
    const props = header();
    expect(screen.queryByTestId('mindmap-marks-menu')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mindmap-marks-chip'));
    expect(screen.getByTestId('mindmap-marks-menu')).toBeInTheDocument();
    expect(screen.getByTestId('mindmap-marks-yellow')).toBeInTheDocument();
    expect(screen.queryByTestId('mindmap-marks-green')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mindmap-marks-yellow'));
    expect(props.onToggleKind).toHaveBeenCalledWith('yellow');
  });

  it('names the chosen lens in the chip', () => {
    header({ selected: new Set(['yellow']) });
    expect(screen.getByTestId('mindmap-marks-chip')).toHaveTextContent('Unclear');
  });

  it('shows the due count on the test chip and starts a round on click', () => {
    const props = header();
    const chip = screen.getByTestId('mindmap-test-chip');
    expect(chip).toHaveTextContent('5');
    fireEvent.click(chip);
    expect(props.onStartRound).toHaveBeenCalled();
  });

  it('hides the test chip when there is nothing to test', () => {
    header({ canTest: false });
    expect(screen.queryByTestId('mindmap-test-chip')).not.toBeInTheDocument();
  });

  it('carries the round progress and the X while a round runs', () => {
    const props = header({ round: { at: 2, total: 5 } });
    expect(screen.getByTestId('mindmap-test-chip')).toHaveTextContent('2 of 5');
    fireEvent.click(screen.getByTestId('mindmap-end-round'));
    expect(props.onEndRound).toHaveBeenCalled();
  });

  it('offers "Suggest more" only while the link layer is on', () => {
    header({ linksOn: false });
    expect(screen.queryByTestId('mindmap-propose-links')).not.toBeInTheDocument();
  });

  it('closes the marks menu on a mousedown that the canvas stops from bubbling', async () => {
    vi.useFakeTimers();
    header();
    // React Flow's pane (d3-zoom) stops propagation of its mousedown; a sibling
    // that does the same stands in for the canvas.
    const pane = document.createElement('div');
    pane.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.appendChild(pane);
    fireEvent.click(screen.getByTestId('mindmap-marks-chip'));
    expect(screen.getByTestId('mindmap-marks-menu')).toBeInTheDocument();
    vi.runAllTimers(); // the close listener attaches on the next tick
    fireEvent.mouseDown(pane);
    expect(screen.queryByTestId('mindmap-marks-menu')).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});

const stored: CoachMessage[] = [
  { id: 'u1', role: 'user', kind: 'unsure', content: 'Where was I unsure?', created_at: '2026-11-22T20:00:00Z' },
  {
    id: 'a1', role: 'assistant', kind: 'unsure', created_at: '2026-11-22T20:00:10Z',
    content: {
      intro: 'Twice you asked the same thing:',
      cards: [{ title: 'The minus before α', sub: '3 tries', chatId: 'c3', evidence: [{ messageId: 'm9', chatId: 'c3', text: 'Why not ≥ h(x)?', date: '2026-11-20' }] }],
      outro: 'The second one still needs a check.',
      actions: [{ kind: 'quiz', label: 'Test min and max' }],
    },
  },
];

describe('CoachColumn (mockup-learning-map §02 B)', () => {
  it('asks the model for a chip without a stored answer', () => {
    const onAsk = vi.fn();
    render(<CoachColumn messages={[]} questionCount={46} branchCount={16} busy={false} error={null} onAsk={onAsk} onJump={vi.fn()} onQuizNow={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByTestId('coach-chip-patterns'));
    expect(onAsk).toHaveBeenCalledWith('patterns');
  });

  it('shows the stored answer for a chip instead of asking again', () => {
    const onAsk = vi.fn();
    const onJump = vi.fn();
    render(<CoachColumn messages={stored} questionCount={46} branchCount={16} busy={false} error={null} onAsk={onAsk} onJump={onJump} onQuizNow={vi.fn()} onClose={vi.fn()} />);
    const chip = screen.getByTestId('coach-chip-unsure');
    expect(chip).toHaveAttribute('data-answered', 'true');
    vi.useFakeTimers();
    try {
      fireEvent.click(chip);
      expect(onAsk).not.toHaveBeenCalled();
      // The chip goes to the QUESTION and its bubble glows like a chat jump —
      // once the scroll settled (three quiet frames) — never the answer
      // (user, 2026-12-14: "nicht die Antwort").
      const bubble = screen.getByTestId('coach-user');
      expect(bubble).not.toHaveClass('syflo-hl-flash');
      act(() => { vi.advanceTimersByTime(100); });
      expect(bubble).toHaveClass('syflo-hl-flash');
      expect(bubble).toHaveAttribute('data-flash', 'true');
      expect(screen.getByTestId('coach-answer')).not.toHaveClass('bg-blue-50');
      act(() => { vi.advanceTimersByTime(1600); });
      expect(bubble).not.toHaveClass('syflo-hl-flash');
    } finally {
      vi.useRealTimers();
    }
    // "Ask again" in the meta line is the way to a fresh answer…
    fireEvent.click(screen.getByTestId('coach-ask-again'));
    expect(onAsk).toHaveBeenCalledWith('unsure');
    // …and a card jumps to the cited question.
    fireEvent.click(screen.getByTestId('coach-card'));
    expect(onJump).toHaveBeenCalledWith('c3', 'm9');
  });

  it('wears the chat anatomy: gray question bubble and the composer pill with the accent send circle (§09 A)', () => {
    render(<CoachColumn messages={stored} questionCount={46} branchCount={16} busy={false} error={null} onAsk={vi.fn()} onJump={vi.fn()} onQuizNow={vi.fn()} onClose={vi.fn()} />);
    const bubble = screen.getByTestId('coach-user');
    expect(bubble).toHaveClass('bg-gray-100');
    expect(bubble).not.toHaveClass('bg-blue-600');
    expect(bubble.style.borderRadius).toBe('2rem');
    expect(screen.getByTestId('coach-composer').firstElementChild).toHaveAttribute('data-look', 'chat');
    expect(screen.getByTestId('coach-composer-send')).toHaveClass('bg-blue-600');
  });

  it('shows the typing dots while the model works, and a fresh answer arrives piece by piece (§10 B)', () => {
    const props = { questionCount: 46, branchCount: 16, error: null, onAsk: vi.fn(), onJump: vi.fn(), onQuizNow: vi.fn(), onClose: vi.fn() };
    const { rerender } = render(<CoachColumn messages={[]} busy={true} {...props} />);
    expect(screen.getByTestId('coach-thinking')).toHaveClass('syflo-typing');
    expect(screen.queryByText(/^(denkt nach|thinking)/i)).toBeNull();
    rerender(<CoachColumn messages={stored} busy={false} {...props} />);
    const answer = screen.getByTestId('coach-answer');
    expect(answer).toHaveAttribute('data-fresh', 'true');
    const pieces = answer.querySelectorAll('.syflo-coach-in');
    expect(pieces.length).toBe(5);
    expect((pieces[0] as HTMLElement).style.animationDelay).toBe('0ms');
    expect((pieces[2] as HTMLElement).style.animationDelay).toBe('180ms');
    expect(screen.getByTestId('coach-user')).toHaveClass('syflo-coach-in');
  });

  it('has no "save as note" pill (user decision 2026-12-14)', () => {
    render(<CoachColumn messages={stored} questionCount={46} branchCount={16} busy={false} error={null} onAsk={vi.fn()} onJump={vi.fn()} onQuizNow={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByTestId('coach-save-note')).toBeNull();
    expect(screen.queryByText(/save as note|als notiz speichern/i)).toBeNull();
  });

  it('leaves stored answers standing still: no reveal for history present at mount', () => {
    render(<CoachColumn messages={stored} questionCount={46} branchCount={16} busy={false} error={null} onAsk={vi.fn()} onJump={vi.fn()} onQuizNow={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByTestId('coach-answer')).not.toHaveAttribute('data-fresh');
    expect(document.querySelectorAll('.syflo-coach-in').length).toBe(0);
  });
});

describe('CoachColumn §18 C (user 2026-12-15: "muss ich nicht immer Wissen testen sehen", draggable like the chat)', () => {
  const quiz = (id: string, user: string): CoachMessage[] => [
    { id: `u-${id}`, role: 'user', kind: 'free', content: user, created_at: '2026-12-15T10:00:00Z' },
    { id, role: 'assistant', kind: 'free', created_at: '2026-12-15T10:00:10Z', content: { intro: 'One.', cards: [], actions: [{ kind: 'quiz', chatId: 'c3' }, { kind: 'branch', chatId: 'c3', label: 'α' }] } },
  ];
  const props = { questionCount: 46, branchCount: 16, busy: false, error: null, onAsk: vi.fn(), onJump: vi.fn(), onQuizNow: vi.fn(), onClose: vi.fn() };

  it('puts "test knowledge" under the first answer only; later answers keep their branch pills', () => {
    render(<CoachColumn messages={[...quiz('a1', 'Where?'), ...quiz('a2', 'Patterns?')]} {...props} />);
    const pills = screen.getAllByTestId('coach-quiz-now');
    expect(pills).toHaveLength(1);
    expect(pills[0].closest('[data-coach-id]')).toHaveAttribute('data-coach-id', 'a1');
    expect(screen.getAllByText('α')).toHaveLength(2);
  });

  it('shows no pill at all when the first answer named no branch', () => {
    const noQuiz: CoachMessage[] = [{ id: 'a0', role: 'assistant', kind: 'free', created_at: '2026-12-15T09:00:00Z', content: { intro: 'Hi.', cards: [], actions: [] } }];
    render(<CoachColumn messages={[...noQuiz, ...quiz('a2', 'Patterns?')]} {...props} />);
    expect(screen.queryByTestId('coach-quiz-now')).toBeNull();
  });

  it('drags the divider like the chat column: 16–32 rem, remembered', () => {
    localStorage.removeItem('syflo.coachPaneWidth');
    render(<CoachColumn messages={[]} {...props} />);
    const aside = screen.getByTestId('coach-column');
    const grip = screen.getByTestId('coach-pane-resizer');
    expect(aside.style.width).toBe('320px');
    expect(grip).toHaveAttribute('role', 'separator');
    expect(grip.className).toContain('cursor-col-resize');
    // jsdom has no pointer capture; the hook calls it on the divider.
    (grip as HTMLElement & { setPointerCapture: unknown }).setPointerCapture = vi.fn();
    (grip as HTMLElement & { releasePointerCapture: unknown }).releasePointerCapture = vi.fn();
    fireEvent.pointerDown(grip, { clientX: 1000, pointerId: 1 });
    fireEvent.pointerMove(grip, { clientX: 900, pointerId: 1 });
    expect(aside.style.width).toBe('420px');
    fireEvent.pointerMove(grip, { clientX: 100, pointerId: 1 });
    expect(aside.style.width).toBe('512px');
    fireEvent.pointerUp(grip);
    expect(localStorage.getItem('syflo.coachPaneWidth')).toBe('512');
  });
});

describe('MapHeader counts (user 2026-12-15 b: gray in both states)', () => {
  it('keeps every chip count gray when the chip is pressed', () => {
    header({ linksOn: true, selected: new Set(['yellow']), round: { at: 1, total: 22 } });
    const grayCount = (chip: HTMLElement) => chip.querySelector('span.text-gray-400');
    expect(grayCount(screen.getByTestId('mindmap-links-chip'))).not.toBeNull();
    expect(grayCount(screen.getByTestId('mindmap-marks-chip'))).not.toBeNull();
    expect(grayCount(screen.getByTestId('mindmap-test-chip'))).not.toBeNull();
    expect(document.querySelector('.text-blue-400')).toBeNull();
  });
});
