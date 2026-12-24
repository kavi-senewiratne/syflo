import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useKeyboardNavigation } from '../hooks/useKeyboardNavigation';

/**
 * The wire between the rules and the screen (ADR-0011). A component says where
 * its items are with one `data-focus-item` attribute; the hook decides which of
 * them wears the focus ring. Nothing else about a component has to change.
 */

function Harness(props: {
  onActivate?: (region: string, item: string) => void;
  onToggleNode?: (item: string, expanded: boolean) => void;
  onReturnToComposer?: (text: string) => void;
  escapeTaken?: boolean;
  // Renders a mind map whose nodes carry the SAME ids as the sidebar rows,
  // which is what the real app does.
  twin?: boolean;
  // The highlights drawer's overlay makes the chat column stop being a region.
  chatCovered?: boolean;
  // No row marked as the open chat — then the ring falls back to the chat.
  noActive?: boolean;
  // The tree view's "All chats" back button; pressing it swaps the view and
  // the button disappears.
  allChatsButton?: boolean;
  // A source region whose single highlight is drawn in three pieces.
  split?: boolean;
  // An open menu — the selection popup and every action menu carry role="menu".
  menu?: boolean;
  // Id of the chat's message row — a different id simulates a chat switch.
  chatMessage?: string;
}) {
  useKeyboardNavigation({
    escapeTaken: props.escapeTaken ?? false,
    modalOpen: false,
    onActivate: pos => props.onActivate?.(pos.region, pos.item),
    onToggleNode: (item, expanded) => props.onToggleNode?.(item, expanded),
    onReturnToComposer: text => props.onReturnToComposer?.(text),
  });

  return (
    <div>
      {props.split && (
        <div data-focus-region="source">
          <span data-focus-item="hl-1">P</span>
          <span data-focus-item="hl-1">(w</span>
          <span data-focus-item="hl-1">t)</span>
        </div>
      )}
      <div data-focus-region="sidebar">
        {props.allChatsButton && <button data-focus-item="sidebar-all-chats">Alle Chats</button>}
        <div data-focus-item="root">Attention Is All You Need</div>
        <div data-focus-item="attention" data-focus-active={props.noActive ? undefined : 'true'}>Self-attention</div>
      </div>
      {/* The real App renders the map AFTER the sidebar, so a document-wide
          lookup finds the sidebar's namesake first. */}
      {props.twin && (
        <div data-focus-region="map">
          <div data-focus-item="root">Attention Is All You Need</div>
        </div>
      )}
      <div data-focus-region={props.chatCovered ? undefined : 'chat'}>
        {/* data-testid mirrors the real app's message rows — the re-landing
            after a keyboard activation looks for exactly this shape. */}
        <div
          data-focus-item={props.chatMessage ?? 'm1'}
          data-testid={`message-row-${props.chatMessage ?? 'm1'}`}
        >
          Why divide by the square root of d_k?
        </div>
        <textarea data-focus-item="composer" aria-label="composer" />
      </div>
      {props.menu && (
        <div role="menu">
          <button>Unclear</button>
          <button>Definition</button>
        </div>
      )}
    </div>
  );
}

const ringed = () => document.querySelector('[data-focus-ring]')?.getAttribute('data-focus-item');

describe('useKeyboardNavigation', () => {
  it('shows no ring at all until the user asks for it', () => {
    render(<Harness />);

    expect(ringed()).toBeUndefined();
  });

  it('falls back to the chat when nothing is marked as the open one', () => {
    render(<Harness noActive />);
    screen.getByLabelText('composer').focus();

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(ringed()).toBe('m1');
  });

  it('carries the ring into the sidebar with the left arrow', () => {
    render(<Harness noActive />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.keyDown(window, { key: 'ArrowLeft' });

    expect(ringed()).toBe('root');
  });

  it('activates the ringed item on Enter', () => {
    const onActivate = vi.fn();
    render(<Harness noActive onActivate={onActivate} />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.keyDown(window, { key: 'Enter' });

    expect(onActivate).toHaveBeenCalledWith('chat', 'm1');
  });

  it('carries the ring into a menu the keyboard opened', () => {
    const { rerender } = render(<Harness noActive />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(ringed()).toBe('m1');

    // Enter on the bubble opens the selection popup — a key was the last input.
    fireEvent.keyDown(window, { key: 'Enter' });
    rerender(<Harness noActive menu />);

    expect(document.querySelector('[role="menu"] [data-focus-ring]')).not.toBeNull();
  });

  it('re-lands on the first message when Enter tears down its own place', async () => {
    // "Open linked chat" closes the menu AND switches chats — the ring's item
    // and region are both gone. Instead of dying, the ring continues on the
    // first message of the new chat (user request 2026-09-12).
    const { rerender } = render(<Harness noActive />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'Enter' }); // opens the menu
    rerender(<Harness noActive menu />);
    expect(document.querySelector('[role="menu"] [data-focus-ring]')).not.toBeNull();

    fireEvent.keyDown(window, { key: 'Enter' }); // presses the menu entry
    // The menu closes and the chat switches to a different one.
    rerender(<Harness noActive chatMessage="m2" />);

    await waitFor(() => expect(ringed()).toBe('m2'));
  });

  it('stays in the sidebar, on the open chat, when Enter swaps the view', async () => {
    // Enter on "Alle Chats" replaces the tree with the root list — the button
    // is gone, but the sidebar (and the row marked as the open chat) is not.
    // The ring must continue there, not die and not teleport into the chat
    // (user request 2026-09-12).
    const { rerender } = render(<Harness allChatsButton />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });        // lands on the active row
    fireEvent.keyDown(window, { key: 'ArrowUp' });       // root
    fireEvent.keyDown(window, { key: 'ArrowUp' });       // the All-chats button
    expect(ringed()).toBe('sidebar-all-chats');

    fireEvent.keyDown(window, { key: 'Enter' });
    rerender(<Harness />); // view swapped, button gone, active row still marked

    await waitFor(() => expect(ringed()).toBe('attention'));
  });

  it('does not teleport the ring when the mouse pressed the menu entry', async () => {
    const { rerender } = render(<Harness noActive />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'Enter' });
    rerender(<Harness noActive menu />);

    // A real mouse click on the menu entry: pointerdown first, then the app
    // closes the menu and switches chats. No keyboard re-landing.
    fireEvent.pointerDown(document.querySelector('[role="menu"] button')!);
    rerender(<Harness noActive chatMessage="m2" />);

    await waitFor(() => expect(ringed()).toBeUndefined());
  });

  it('leaves the ring alone when a mouse gesture opens the menu', () => {
    // The selection popup carries role="menu" as well, and dragging across the
    // PDF opens it: the ring jumped out of the structure into that popup all by
    // itself (user report 2026-08-12). A pointerdown precedes every such menu.
    const { rerender } = render(<Harness noActive />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.pointerDown(document.body);
    rerender(<Harness noActive menu />);

    expect(ringed()).toBe('m1');
    expect(document.querySelector('[role="menu"] [data-focus-ring]')).toBeNull();
  });

  it('drops the ring and hands the character to the composer on any printable key', () => {
    const onReturnToComposer = vi.fn();
    render(<Harness noActive onReturnToComposer={onReturnToComposer} />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.keyDown(window, { key: 'h' });

    expect(onReturnToComposer).toHaveBeenCalledWith('h');
    expect(ringed()).toBeUndefined();
  });

  it('rings the item of the region it is in, not a namesake in another region', () => {
    // The mind map and the sidebar both key their items by chat id, so a
    // document-wide lookup would always paint the sidebar row and the ring
    // would appear stuck (found in the running app, 2026-08-10).
    render(<Harness noActive twin />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'ArrowUp' });

    const ring = document.querySelector('[data-focus-ring]');
    expect(ring?.closest('[data-focus-region]')?.getAttribute('data-focus-region')).toBe('map');
  });

  it('hands the keys back to a text field the user clicked into', () => {
    // The whole design rests on the browser knowing which target has focus —
    // so it must be asked, not second-guessed from React state.
    render(<Harness noActive />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(ringed()).toBe('m1');

    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });

    expect(ringed()).toBeUndefined();
  });

  it('drops a ring whose region has disappeared under it', () => {
    // Opening the highlights drawer covers the chat column, and the ring must
    // not stay stranded on an element nobody can see (found in the running
    // app, 2026-08-10).
    const { rerender } = render(<Harness noActive />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(ringed()).toBe('m1');

    rerender(<Harness noActive chatCovered />);

    expect(ringed()).toBeUndefined();
  });

  it('starts where the app already says the user is', () => {
    // The sidebar already marks the open chat with a blue pill. The first
    // Escape must agree with it, or the ring appears somewhere the user was
    // not looking (user report 2026-08-11).
    render(<Harness />);
    screen.getByLabelText('composer').focus();

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(ringed()).toBe('attention');
  });

  it('returns to wherever the ring was last, once it has been somewhere', () => {
    render(<Harness />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(ringed()).toBe('attention');
    fireEvent.keyDown(window, { key: 'ArrowUp' });
    expect(ringed()).toBe('root');

    fireEvent.keyDown(window, { key: 'h' });
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(ringed()).toBe('root');
  });

  it('takes Tab out of the app so there is only one focus indicator', () => {
    // Two systems — the browser's focus outline and the ring — read as two
    // places the keyboard is (user report 2026-08-11).
    render(<Harness />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });

    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves Tab alone inside a text field, where forms need it', () => {
    render(<Harness />);
    screen.getByLabelText('composer').focus();

    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });

  it('puts the ring away when Escape is pressed a second time', () => {
    render(<Harness />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(ringed()).toBe('attention');

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(ringed()).toBeUndefined();
  });

  it('rings every piece an item is drawn in', () => {
    // A highlight wrapping over lines — or a formula split into baseline
    // bands — is one item painted several times (user report 2026-08-11).
    render(<Harness split />);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });

    expect(document.querySelectorAll('[data-focus-ring]').length).toBe(3);
  });

  it('keeps its hands off Escape while an overlay is open', () => {
    render(<Harness escapeTaken />);
    screen.getByLabelText('composer').focus();

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(ringed()).toBeUndefined();
  });

  // The note field reverts its draft on Escape; the capture listener used to
  // blur it first, and the blur saved the emptied draft as a deletion
  // (running app, 2026-11-21).
  it('leaves Escape to a text field that declares it owns it', () => {
    render(
      <div>
        <Harness />
        <textarea aria-label="note" data-owns-escape="true" />
      </div>,
    );
    const note = screen.getByLabelText('note');
    note.focus();

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(document.activeElement).toBe(note);
    expect(ringed()).toBeUndefined();
  });
});

/**
 * An item taller than the window it is SEEN THROUGH shows its top, not its
 * middle. The window is the scroller, not the viewport: a transcript block of
 * 463 px in a 230 px list is small against a 900 px screen, so measuring the
 * screen scrolled it to the middle and the ring drew a line through the text
 * at both edges (user report with picture 2026-08-17).
 */
describe('useKeyboardNavigation — a tall item in a short list', () => {
  function TallHarness() {
    useKeyboardNavigation({
      escapeTaken: false,
      modalOpen: false,
      onActivate: () => {},
      onToggleNode: () => {},
      onReturnToComposer: () => {},
    });
    return (
      <div>
        <div data-focus-region="source">
          <div style={{ overflowY: 'auto' }} data-testid="list">
            <div data-focus-item="block" data-testid="block">A long passage.</div>
          </div>
        </div>
        <div data-focus-region="chat">
          <div data-focus-item="m1" data-focus-active="true">Why?</div>
          <textarea data-focus-item="composer" aria-label="composer" />
        </div>
      </div>
    );
  }

  function measure(el: HTMLElement, top: number, height: number) {
    el.getBoundingClientRect = () =>
      ({ top, bottom: top + height, left: 0, right: 300, width: 300, height, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
  }

  it('scrolls its top into sight instead of its middle', () => {
    const scrolls: (ScrollIntoViewOptions | undefined)[] = [];
    const original = window.HTMLElement.prototype.scrollIntoView;
    window.HTMLElement.prototype.scrollIntoView = function (arg?: boolean | ScrollIntoViewOptions) {
      scrolls.push(arg as ScrollIntoViewOptions);
    };

    render(<TallHarness />);
    // The block is twice as tall as its list — and both fit comfortably into
    // jsdom's 768 px "screen", which is exactly the trap.
    measure(screen.getByTestId('list'), 269, 230);
    measure(screen.getByTestId('block'), 152, 463);
    screen.getByLabelText('composer').focus();

    fireEvent.keyDown(window, { key: 'Escape' });
    // Only the walk INTO the block is under test — the chat item it starts on
    // has no geometry at all here.
    scrolls.length = 0;
    fireEvent.keyDown(window, { key: 'ArrowLeft' });

    window.HTMLElement.prototype.scrollIntoView = original;
    expect(ringed()).toBe('block');
    expect(scrolls).toContainEqual({ block: 'start' });
    expect(scrolls).not.toContainEqual({ block: 'nearest' });
  });
});

/**
 * The glow announces "the keyboard is here now" — once, on entering. Walking a
 * list with the arrows must not repeat it (user report 2026-08-17: every step
 * through the transcript lit the ring up again).
 *
 * Two causes, both here: `data-glow` was left on the overlay forever, and every
 * move hid the ring for a frame — the ring was drawn on the item's OLD position,
 * found it outside the list and hid, then reappeared once the scroll had
 * happened. A `display:none` and back restarts a CSS animation.
 */
describe('useKeyboardNavigation — the glow only announces the entry', () => {
  function ListHarness() {
    useKeyboardNavigation({
      escapeTaken: false,
      modalOpen: false,
      onActivate: () => {},
      onToggleNode: () => {},
      onReturnToComposer: () => {},
    });
    return (
      <div>
        <div data-focus-region="source" data-testid="pane">
          <div style={{ overflowY: 'auto' }} data-testid="list">
            <div data-focus-item="b1" data-testid="b1">First</div>
            <div data-focus-item="b2" data-testid="b2">Second</div>
          </div>
        </div>
        <div data-focus-region="chat">
          <div data-focus-item="m1" data-focus-active="true">Why?</div>
          <textarea data-focus-item="composer" aria-label="composer" />
        </div>
      </div>
    );
  }

  const rect = (top: number, height: number) =>
    ({ top, bottom: top + height, left: 0, right: 300, width: 300, height, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

  /**
   * jsdom reports every box as 0×0, and the ring is CLIPPED to the pane and to
   * the scroller — so without geometry it can never be drawn at all. This lays
   * out a 100 px list inside a 200 px pane, with the second row below the fold
   * until something scrolls it in.
   */
  function layOut() {
    const second = screen.getByTestId('b2');
    screen.getByTestId('pane').getBoundingClientRect = () => rect(0, 200);
    screen.getByTestId('list').getBoundingClientRect = () => rect(0, 100);
    screen.getByTestId('b1').getBoundingClientRect = () => rect(0, 50);
    let scrolled = false;
    second.getBoundingClientRect = () => (scrolled ? rect(40, 50) : rect(200, 50));
    second.scrollIntoView = () => { scrolled = true; };
  }

  const overlay = () => document.getElementById('syflo-focus-ring');

  it('lets go of the glow once it has run', async () => {
    render(<ListHarness />);
    layOut();
    screen.getByLabelText('composer').focus();

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    // The frame loop spends the pending glow one frame later.
    await waitFor(() => expect(overlay()?.dataset.glow).toBe('true'));

    fireEvent.animationEnd(overlay()!);

    expect(overlay()?.dataset.glow).toBeUndefined();
  });

  it('keeps the ring on screen while it steps to an item further down', async () => {
    render(<ListHarness />);
    layOut();
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await waitFor(() => expect(overlay()?.dataset.visible).toBe('true'));

    fireEvent.keyDown(window, { key: 'ArrowDown' });

    expect(ringed()).toBe('b2');
    // Never hidden in between: a display:none and back would restart the pulse.
    expect(overlay()?.dataset.visible).toBe('true');
  });
});

/**
 * A long answer is ONE item, and its window shows only its first screen. `↓`
 * used to jump to the question stepper right away, so the rest of the answer
 * was unreachable from the keyboard (user report with picture 2026-12-02).
 * Now `↓` / `↑` page through the item and move on only once its far edge is
 * in sight (mockup-keyboard-ring §02 A).
 */
describe('useKeyboardNavigation — paging through an item taller than its window', () => {
  function LongHarness() {
    useKeyboardNavigation({
      escapeTaken: false,
      modalOpen: false,
      onActivate: () => {},
      onToggleNode: () => {},
      onReturnToComposer: () => {},
    });
    return (
      <div data-focus-region="chat" data-testid="chat">
        <div style={{ overflowY: 'auto' }} data-testid="list">
          <div data-focus-item="m1" data-focus-active="true" data-testid="m1">A very long answer.</div>
          <div data-focus-item="stepper" data-testid="stepper">2/2</div>
        </div>
        <textarea data-focus-item="composer" aria-label="composer" />
      </div>
    );
  }

  const rect = (top: number, height: number) =>
    ({ top, bottom: top + height, left: 0, right: 300, width: 300, height, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

  // A 2000 px answer in a 500 px list, the stepper right under it and the
  // composer under the list (jsdom gives every box 0×0 — and a composer at
  // top 0 would be the row between the answer and the stepper).
  function layOut(answerTop: number) {
    screen.getByTestId('chat').getBoundingClientRect = () => rect(0, 600);
    screen.getByTestId('list').getBoundingClientRect = () => rect(0, 500);
    screen.getByTestId('m1').getBoundingClientRect = () => rect(answerTop, 2000);
    screen.getByTestId('stepper').getBoundingClientRect = () => rect(answerTop + 2000, 40);
    screen.getByLabelText('composer').getBoundingClientRect = () => rect(520, 60);
  }

  it('spends the arrow on a page of the item, and moves on once its end is in sight', () => {
    const original = window.HTMLElement.prototype.scrollIntoView;
    const scrolls: (ScrollIntoViewOptions | undefined)[] = [];
    window.HTMLElement.prototype.scrollIntoView = function (arg?: boolean | ScrollIntoViewOptions) {
      scrolls.push(arg as ScrollIntoViewOptions);
    };
    const { rerender } = render(<LongHarness />);
    const scrollBy = vi.fn();
    screen.getByTestId('list').scrollBy = scrollBy;
    layOut(0);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(ringed()).toBe('m1');

    fireEvent.keyDown(window, { key: 'ArrowDown' });
    // 80 % of the 500 px window, not a move.
    expect(scrollBy).toHaveBeenCalledWith({ top: 400 });
    expect(ringed()).toBe('m1');

    // The page was turned; a render in between (a streaming answer, a ticking
    // clock) must not snap the item back to its first screen.
    layOut(-400);
    scrolls.length = 0;
    rerender(<LongHarness />);
    expect(scrolls).not.toContainEqual({ block: 'start' });

    // The end is in sight: now the arrow moves the ring.
    layOut(-1600);
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(scrollBy).toHaveBeenCalledTimes(1);
    expect(ringed()).toBe('stepper');

    window.HTMLElement.prototype.scrollIntoView = original;
  });

  it('lands on the END of a tall item it enters from below', () => {
    const original = window.HTMLElement.prototype.scrollIntoView;
    const scrolls: (ScrollIntoViewOptions | undefined)[] = [];
    window.HTMLElement.prototype.scrollIntoView = function (arg?: boolean | ScrollIntoViewOptions) {
      scrolls.push(arg as ScrollIntoViewOptions);
    };
    render(<LongHarness />);
    screen.getByTestId('list').scrollBy = vi.fn();
    // The stepper is on screen, the answer entirely above the window.
    screen.getByTestId('chat').getBoundingClientRect = () => rect(0, 600);
    screen.getByTestId('list').getBoundingClientRect = () => rect(0, 500);
    screen.getByTestId('m1').getBoundingClientRect = () => rect(-2900, 2000);
    screen.getByTestId('stepper').getBoundingClientRect = () => rect(100, 40);
    screen.getByLabelText('composer').getBoundingClientRect = () => rect(520, 60);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'ArrowDown' }); // m1 → stepper (end already in sight)
    expect(ringed()).toBe('stepper');

    scrolls.length = 0;
    fireEvent.keyDown(window, { key: 'ArrowUp' });
    expect(ringed()).toBe('m1');
    expect(scrolls).toContainEqual({ block: 'end' });
    expect(scrolls).not.toContainEqual({ block: 'start' });

    window.HTMLElement.prototype.scrollIntoView = original;
  });
});

/**
 * A long answer with a branch link inside it: the link is an item of its own
 * and comes AFTER the answer in reading order. `↓` walks what is on the
 * screen — the link when a page shows it, a page of the answer otherwise —
 * and leaves past the link once the end is in sight, instead of pulling the
 * ring back up to it (measured 1700 px in the running app, 2026-12-02).
 */
describe('useKeyboardNavigation — a nested item inside a tall one', () => {
  function NestedHarness() {
    useKeyboardNavigation({
      escapeTaken: false,
      modalOpen: false,
      onActivate: () => {},
      onToggleNode: () => {},
      onReturnToComposer: () => {},
    });
    return (
      <div data-focus-region="chat" data-testid="chat">
        <div style={{ overflowY: 'auto' }} data-testid="list">
          <div data-focus-item="m1" data-focus-active="true" data-testid="m1">
            A very long answer with a <span data-focus-item="link" data-testid="link">branch link</span> in it.
          </div>
          <div data-focus-item="stepper" data-testid="stepper">2/2</div>
        </div>
        <textarea data-focus-item="composer" aria-label="composer" />
      </div>
    );
  }

  const rect = (top: number, height: number) =>
    ({ top, bottom: top + height, left: 0, right: 300, width: 300, height, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

  // A 2000 px answer in a 500 px list, the link 1200 px into it.
  function layOut(answerTop: number) {
    screen.getByTestId('chat').getBoundingClientRect = () => rect(0, 600);
    screen.getByTestId('list').getBoundingClientRect = () => rect(0, 500);
    screen.getByTestId('m1').getBoundingClientRect = () => rect(answerTop, 2000);
    screen.getByTestId('link').getBoundingClientRect = () => rect(answerTop + 1200, 40);
    screen.getByTestId('stepper').getBoundingClientRect = () => rect(answerTop + 2000, 40);
    screen.getByLabelText('composer').getBoundingClientRect = () => rect(520, 60);
  }

  it('stops on the link when a page shows it, then pages on and leaves past it', () => {
    const original = window.HTMLElement.prototype.scrollIntoView;
    const scrolls: (ScrollIntoViewOptions | undefined)[] = [];
    window.HTMLElement.prototype.scrollIntoView = function (arg?: boolean | ScrollIntoViewOptions) {
      scrolls.push(arg as ScrollIntoViewOptions);
    };
    render(<NestedHarness />);
    const scrollBy = vi.fn();
    screen.getByTestId('list').scrollBy = scrollBy;
    layOut(0);
    screen.getByLabelText('composer').focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(ringed()).toBe('m1');

    fireEvent.keyDown(window, { key: 'ArrowDown' }); // link off screen: a page
    expect(scrollBy).toHaveBeenCalledTimes(1);
    layOut(-400);
    fireEvent.keyDown(window, { key: 'ArrowDown' }); // still off screen: a page
    expect(scrollBy).toHaveBeenCalledTimes(2);
    layOut(-800);
    fireEvent.keyDown(window, { key: 'ArrowDown' }); // link at 400: on the new page
    expect(ringed()).toBe('link');
    expect(scrollBy).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(window, { key: 'ArrowDown' }); // from the link: a page, ring back on the answer
    expect(scrollBy).toHaveBeenCalledTimes(3);
    expect(ringed()).toBe('m1');
    layOut(-1200);
    fireEvent.keyDown(window, { key: 'ArrowDown' }); // link at 0 was on screen before: not again
    expect(scrollBy).toHaveBeenCalledTimes(4);
    expect(ringed()).toBe('m1');
    layOut(-1528);
    fireEvent.keyDown(window, { key: 'ArrowDown' }); // end in sight: leave, past the link
    expect(scrollBy).toHaveBeenCalledTimes(4);
    expect(ringed()).toBe('stepper');

    // Back up from the stepper: onto the answer's END, not the off-screen link.
    scrolls.length = 0;
    fireEvent.keyDown(window, { key: 'ArrowUp' });
    expect(ringed()).toBe('m1');
    expect(scrolls).toContainEqual({ block: 'end' });

    window.HTMLElement.prototype.scrollIntoView = original;
  });
});
