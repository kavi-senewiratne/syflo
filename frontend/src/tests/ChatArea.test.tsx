import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { createRef } from 'react';
import { ChatArea, type ChatAreaHandle } from '../components/ChatArea';
import type { ChatDetail } from '../types';
import type { PcmRecorder } from '../audio/recorder';

const mockChat: ChatDetail = {
  id: '1',
  title: 'Test Chat',
  parent_id: null,
  parent_word: null,
  created_at: new Date().toISOString(),
  messages: [
    { id: 'm1', chat_id: '1', role: 'user', content: 'Hello there', created_at: new Date().toISOString() },
    { id: 'm2', chat_id: '1', role: 'assistant', content: 'Hi! How can I help?', created_at: new Date().toISOString() },
  ],
  children: [],
};

const defaultProps = {
  streaming: false,
  onSendMessage: vi.fn().mockResolvedValue(undefined),
  onWordRightClick: vi.fn(),
  onSelectChat: vi.fn(),
};

describe('ChatArea', () => {
  beforeEach(() => {
    defaultProps.onSendMessage.mockClear();
    defaultProps.onWordRightClick.mockClear();
  });

  it('shows welcome screen when no chat selected', () => {
    render(<ChatArea chat={null} loading={false} {...defaultProps} />);
    expect(screen.getByText(/How can I help you today/i)).toBeInTheDocument();
  });

  it('renders chat messages', () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
    expect(screen.getByText('Hello there')).toBeInTheDocument();
    expect(screen.getByText('Hi! How can I help?')).toBeInTheDocument();
  });

  it('displays chat title', () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
    expect(screen.getByText('Test Chat')).toBeInTheDocument();
  });

  it('sends message on Enter key', async () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i);
    fireEvent.change(textarea, { target: { value: 'Hello!' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    await waitFor(() => expect(defaultProps.onSendMessage).toHaveBeenCalledWith('Hello!', [], undefined, null));
  });

  it('opens the feedback dialog on /feedback instead of sending a message', async () => {
    const onOpenFeedback = vi.fn();
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} onOpenFeedback={onOpenFeedback} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i);
    fireEvent.change(textarea, { target: { value: '/feedback the picker closes too fast' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });

    await waitFor(() => expect(onOpenFeedback).toHaveBeenCalledWith('the picker closes too fast'));
    expect(defaultProps.onSendMessage).not.toHaveBeenCalled();
    expect(textarea).toHaveValue('');
  });

  it('shows the /feedback suggestion while typing the command word, and opens the dialog on click', async () => {
    const onOpenFeedback = vi.fn();
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} onOpenFeedback={onOpenFeedback} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i);

    fireEvent.change(textarea, { target: { value: '/fee' } });
    const suggestion = screen.getByTestId('slash-item-feedback');
    expect(suggestion).toBeInTheDocument();

    fireEvent.click(suggestion);
    expect(onOpenFeedback).toHaveBeenCalledWith('');
    expect(textarea).toHaveValue('');
  });

  it('completes to "/feedback " on Tab while the suggestion is shown', () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} onOpenFeedback={vi.fn()} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i);

    fireEvent.change(textarea, { target: { value: '/fee' } });
    fireEvent.keyDown(textarea, { key: 'Tab' });

    expect(textarea).toHaveValue('/feedback ');
  });

  it('highlights the typed "/feedback" word inside the input itself, even after the suggestion popover is gone', () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} onOpenFeedback={vi.fn()} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i);

    fireEvent.change(textarea, { target: { value: '/feedback ishlj' } });

    const overlay = screen.getByTestId('chat-textarea-highlight');
    expect(overlay).toHaveTextContent('/feedback ishlj');
    expect(overlay.querySelector('span')).toHaveTextContent('/feedback');
    expect(screen.queryByTestId('slash-item-feedback')).not.toBeInTheDocument();
  });

  it('does not highlight a word that only starts with /feedback without a boundary', () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} onOpenFeedback={vi.fn()} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i);

    fireEvent.change(textarea, { target: { value: '/feedbackxyz' } });

    expect(screen.getByTestId('chat-textarea-highlight').querySelector('span')).toBeNull();
  });

  it('hides the /feedback suggestion once a space is typed (arguments started)', () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} onOpenFeedback={vi.fn()} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i);

    fireEvent.change(textarea, { target: { value: '/feedback hi' } });
    expect(screen.queryByTestId('slash-item-feedback')).not.toBeInTheDocument();
  });

  it('opens the feedback dialog with empty text for bare /feedback', async () => {
    const onOpenFeedback = vi.fn();
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} onOpenFeedback={onOpenFeedback} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i);
    fireEvent.change(textarea, { target: { value: '/feedback' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });

    await waitFor(() => expect(onOpenFeedback).toHaveBeenCalledWith(''));
  });

  it('does not send empty message', async () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i);
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    expect(defaultProps.onSendMessage).not.toHaveBeenCalled();
  });

  it('shows parent_word when chat is a child', () => {
    const childChat = { ...mockChat, parent_word: 'quantum', parent_id: '0' };
    render(<ChatArea chat={childChat} loading={false} {...defaultProps} />);
    expect(screen.getByText(/quantum/i)).toBeInTheDocument();
  });


  // Der Branch-Header zeigt die WIEDERHERGESTELLTE Passage, wenn das Modell
  // eine geliefert hat: aus dem PDF kommt "σ 2 B ← 1 m m ∑ i =1 ( x i − μ B ) 2",
  // angezeigt wird die gesetzte Formel (Nutzerentscheidung 2026-08-02,
  // Variante B). parent_word bleibt der wörtliche Anker.
  it('zeigt parent_word_display statt der rohen Passage im Branch-Header', () => {
    const childChat = {
      ...mockChat,
      parent_id: '0',
      parent_word: 'σ 2 B ← 1 m m ∑ i =1 ( x i − μ B ) 2',
      parent_word_display: '$\\sigma_B^2 \\leftarrow \\frac{1}{m}\\sum_{i=1}^m (x_i - \\mu_B)^2$',
    };
    render(<ChatArea chat={childChat} loading={false} {...defaultProps} />);

    const quote = screen.getByTestId('branched-from-quote');
    expect(quote.textContent).not.toContain('σ 2 B ←');
    expect(quote.querySelector('.katex')).toBeTruthy();
  });

  // Ohne Display-Fassung (Ollama, Kontingent leer) bleibt es beim Wortlaut.
  it('fällt ohne parent_word_display auf die wörtliche Passage zurück', () => {
    const childChat = { ...mockChat, parent_id: '0', parent_word: 'σ 2 B ← 1 m' };
    render(<ChatArea chat={childChat} loading={false} {...defaultProps} />);

    expect(screen.getByTestId('branched-from-quote').textContent).toContain('σ 2 B ← 1 m');
  });

  // Spec-Änderung 2026-07-21 (Highlights-Drawer, Grill-Entscheidung 5): der
  // Header ist jetzt PERMANENT — auch bei Branch-Chats —, damit der
  // Highlights-Knopf einen festen Ort hat.
  it('zeigt den Header auch bei Branch-Chats (permanenter Header)', () => {
    const childChat = { ...mockChat, parent_word: 'quantum', parent_id: '0' };
    render(<ChatArea chat={childChat} loading={false} {...defaultProps} />);
    expect(screen.getByTestId('chat-header-shell')).toBeInTheDocument();
  });

  it('ruft onToggleHighlights beim Klick auf den Highlights-Knopf im Header', () => {
    const onToggleHighlights = vi.fn();
    render(
      <ChatArea
        chat={mockChat}
        loading={false}
        {...defaultProps}
        onToggleHighlights={onToggleHighlights}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /highlights/i }));
    expect(onToggleHighlights).toHaveBeenCalled();
  });

  it('bietet ohne onToggleHighlights keinen Highlights-Knopf an', () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
    expect(screen.queryByRole('button', { name: /highlights/i })).toBeNull();
  });

  it('scrollToMessage scrollt zur Nachricht und lässt die Zeile ~1,5 s aufblinken', () => {
    const scrollIntoView = vi.fn();
    const original = window.HTMLElement.prototype.scrollIntoView;
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
    const ref = createRef<ChatAreaHandle>();
    render(<ChatArea ref={ref} chat={mockChat} loading={false} {...defaultProps} />);

    vi.useFakeTimers();
    try {
      act(() => ref.current!.scrollToMessage('m1'));

      // A question parks below the top edge by scrolling the column itself
      // (like the question navigation), never via scrollIntoView, which
      // centered a row taller than the column and hid the bubble (2026-12-14).
      expect(scrollIntoView).not.toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }));
      const row = screen.getByTestId('message-row-m1');
      // Der Flash startet erst nach Scroll-Ruhe (3 stabile rAF-Frames,
      // Nutzerkorrektur 2026-07-22) — sonst verpasst man das Aufblinken,
      // während die Zeile noch ins Sichtfeld scrollt. In jsdom bleibt
      // scrollTop konstant, also gilt der Scroll nach ~4 Frames als ruhig.
      expect(row).not.toHaveAttribute('data-flash');
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(row).toHaveAttribute('data-flash', 'true');
      // A question glows on its bubble, never on the full-width row (the row
      // lit the empty half left of the bubble; coach-card jump, 2026-12-06).
      expect(row).not.toHaveClass('syflo-hl-flash');
      expect(row.querySelector('[data-bubble="user"]')).not.toBeNull();

      act(() => {
        vi.advanceTimersByTime(1600);
      });
      expect(row).not.toHaveAttribute('data-flash');
    } finally {
      vi.useRealTimers();
      window.HTMLElement.prototype.scrollIntoView = original;
    }
  });

  it('scrollToMessage mit Range scrollt zur Markierung selbst, nicht nur zur Zeile', () => {
    // Bei langen Nachrichten liegt die Markierung sonst außerhalb des
    // Sichtfelds, obwohl die Zeile zentriert wurde (Nutzer-Report 2026-07-22).
    const scrollIntoView = vi.fn();
    const original = window.HTMLElement.prototype.scrollIntoView;
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
    try {
      const longChat: ChatDetail = {
        ...mockChat,
        messages: [
          ...mockChat.messages,
          {
            id: 'm9',
            chat_id: '1',
            role: 'assistant',
            content:
              'Intro paragraph that goes on for a while.\n\nSecond paragraph.\n\nThe marked passage sits far down in a very long message.',
            created_at: new Date().toISOString(),
          },
        ],
      };
      const ref = createRef<ChatAreaHandle>();
      render(<ChatArea ref={ref} chat={longChat} loading={false} {...defaultProps} />);

      const row = screen.getByTestId('message-row-m9');
      const root = row.querySelector('[data-chat-content]')!;
      const text = root.textContent ?? '';
      const start = text.indexOf('marked passage');
      act(() =>
        ref.current!.scrollToMessage('m9', {
          startOffset: start,
          endOffset: start + 'marked passage'.length,
          color: 'green',
        }),
      );

      expect(scrollIntoView).toHaveBeenCalled();
      const target = scrollIntoView.mock.instances.at(-1) as HTMLElement;
      expect(target).not.toBe(row);
      expect(target.textContent).toContain('marked passage');
    } finally {
      window.HTMLElement.prototype.scrollIntoView = original;
    }
  });

  it('rendert den highlightsDrawer-Slot über dem Chat-Inhalt', () => {
    render(
      <ChatArea
        chat={mockChat}
        loading={false}
        {...defaultProps}
        highlightsDrawer={<div data-testid="drawer-stub">drawer</div>}
      />,
    );
    expect(screen.getByTestId('drawer-stub')).toBeInTheDocument();
    // Chat bleibt gemountet (Scroll-Position/Streaming gehen nicht verloren).
    expect(screen.getByText('Hello there')).toBeInTheDocument();
  });

  it('truncates a long branched-from quote in the header and mounts a hover tooltip with the full text', async () => {
    // jsdom has no layout — horizontal overflow (scrollWidth > clientWidth)
    // must be mocked for the tooltip to mount.
    const scrollSpy = vi
      .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
      .mockReturnValue(600);
    const clientSpy = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockReturnValue(400);
    try {
      const longWord =
        'establishes a new single-model state-of-the-art BLEU score of 41.8 after training for 3.5 days on eight GPUs';
      const childChat = { ...mockChat, parent_word: longWord, parent_id: '0' };
      render(<ChatArea chat={childChat} loading={false} {...defaultProps} />);

      // The header line stays truncated; the tooltip mounts with the full quote.
      const quote = screen.getByTestId('branched-from-quote');
      expect(quote.className).toContain('truncate');
      const tooltip = await screen.findByTestId('branched-from-tooltip');
      expect(tooltip.textContent).toContain(longWord);
      expect(screen.getByTestId('branched-from-quote').className).toContain('truncate');
      // No chevron/dropdown to toggle anymore — the tooltip is CSS-driven
      // (group-hover/group-focus-within), always mounted once overflowing.
      expect(screen.queryByTestId('branched-from-toggle')).not.toBeInTheDocument();
      expect(screen.queryByTestId('branched-from-dropdown')).not.toBeInTheDocument();
    } finally {
      scrollSpy.mockRestore();
      clientSpy.mockRestore();
    }
  });

  it('does not mount the tooltip when the quote fits on one line', () => {
    const childChat = { ...mockChat, parent_word: 'quantum', parent_id: '0' };
    render(<ChatArea chat={childChat} loading={false} {...defaultProps} />);
    expect(screen.queryByTestId('branched-from-tooltip')).not.toBeInTheDocument();
  });

  it('keeps a branched-from quote on one line even with an embedded hard line break (2026-07-31)', () => {
    // PDF selections falling back to the browser's raw sel.toString() can
    // carry markdown hard-break syntax (line ending in 2+ spaces before \n)
    // from pdf.js's per-line <br> elements — that used to render as a real
    // <br/>, breaking the header out of its single-line layout.
    const childChat = { ...mockChat, parent_word: 'Berechnung der Varianz  \nUnter der Annahme', parent_id: '0' };
    render(<ChatArea chat={childChat} loading={false} {...defaultProps} />);
    const quote = screen.getByTestId('branched-from-quote');
    expect(quote.querySelector('br')).toBeNull();
    expect(quote.textContent).toContain('Berechnung der Varianz');
    expect(quote.textContent).toContain('Unter der Annahme');
  });

  it('renders math in the branched-from quote as KaTeX instead of raw LaTeX (2026-07-26)', () => {
    const childChat = { ...mockChat, parent_word: 'Energie $E(w_t)$ erklärt', parent_id: '0' };
    render(<ChatArea chat={childChat} loading={false} {...defaultProps} />);
    const quote = screen.getByTestId('branched-from-quote');
    // The formula renders as a KaTeX element; the raw delimiters disappear.
    expect(quote.querySelector('.katex')).not.toBeNull();
    expect(quote.textContent).not.toContain('$E(w_t)$');
    expect(quote.textContent).toContain('Energie');
  });

  it('keeps $$…$$ display math in the branched-from quote on one line; only the tooltip shows it as a block (2026-11-21)', async () => {
    // The quote opened with a display formula; normalizeMathDelimiters turns
    // `$$…$$` into a block and the header stacked the formulas under each
    // other instead of clipping to one line.
    const scrollSpy = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(900);
    const clientSpy = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    try {
      const word =
        '$$V_k(x) = \\min \\left[ g(x), \\max_{u \\in U} V_{k+1}(f(x, u, d)) \\right]$$ $g(x)$: Margin-Funktion. $$\\phi(x) := \\begin{cases} a & b \\\\ c & d \\end{cases}$$';
      const childChat = { ...mockChat, parent_word: word, parent_id: '0' };
      render(<ChatArea chat={childChat} loading={false} {...defaultProps} />);
      const quote = screen.getByTestId('branched-from-quote');
      expect(quote.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(3);
      expect(quote.querySelector('.katex-display')).toBeNull();
      expect(quote.className).toContain('syflo-math-fade');
      const tooltip = await screen.findByTestId('branched-from-tooltip');
      expect(tooltip.querySelectorAll('.katex-display').length).toBe(2);
      expect(tooltip.textContent).toContain('Margin-Funktion');
    } finally {
      scrollSpy.mockRestore();
      clientSpy.mockRestore();
    }
  });

  it('uses the same spacing between all message bubbles', () => {
    const chatWithGroupedMessages: ChatDetail = {
      ...mockChat,
      messages: [
        { id: 'm1', chat_id: '1', role: 'user', content: 'First', created_at: new Date().toISOString() },
        { id: 'm2', chat_id: '1', role: 'user', content: 'Second', created_at: new Date().toISOString() },
        { id: 'm3', chat_id: '1', role: 'assistant', content: 'Third', created_at: new Date().toISOString() },
      ],
    };

    render(<ChatArea chat={chatWithGroupedMessages} loading={false} {...defaultProps} />);

    expect(screen.getByTestId('message-row-m1')).toHaveStyle({ marginTop: '0px' });
    expect(screen.getByTestId('message-row-m2')).toHaveStyle({ marginTop: '2rem' });
    expect(screen.getByTestId('message-row-m3')).toHaveStyle({ marginTop: '2rem' });
  });

  it('centers the content shell and input shell in the chat window', () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);

    const headerShell = screen.getByTestId('chat-header-shell');
    const contentShell = screen.getByTestId('chat-content-shell');
    const inputShell = screen.getByTestId('chat-input-shell');
    const headerWrapper = headerShell.parentElement as HTMLElement;
    const contentWrapper = contentShell.parentElement as HTMLElement;
    const inputWrapper = inputShell.parentElement as HTMLElement;

    expect(headerWrapper.className).toContain('justify-center');
    expect(headerShell).toHaveStyle({ width: '46rem', maxWidth: '100%' });
    expect(contentWrapper.className).toContain('justify-center');
    expect(contentShell).toHaveStyle({ width: '46rem', maxWidth: '100%' });
    expect(inputWrapper.className).toContain('justify-center');
    expect(inputShell).toHaveStyle({ width: '46rem', maxWidth: '100%' });
  });

  describe('Anhang-Plus-Menü', () => {
    it('öffnet beim Klick auf Plus ein Menü, nicht direkt den File-Picker', () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      expect(screen.queryByTestId('attach-menu')).not.toBeInTheDocument();
      fireEvent.click(screen.getByTestId('attach-plus-button'));
      expect(screen.getByTestId('attach-menu')).toBeInTheDocument();
      expect(screen.getByTestId('attach-menu-files')).toHaveTextContent(/Media/i);
    });

    it('schließt das Menü, wenn man "Media" auswählt', () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      fireEvent.click(screen.getByTestId('attach-plus-button'));
      fireEvent.click(screen.getByTestId('attach-menu-files'));
      expect(screen.queryByTestId('attach-menu')).not.toBeInTheDocument();
    });

    it('schließt das Menü beim Klick außerhalb', () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      fireEvent.click(screen.getByTestId('attach-plus-button'));
      expect(screen.getByTestId('attach-menu')).toBeInTheDocument();
      fireEvent.mouseDown(document.body);
      expect(screen.queryByTestId('attach-menu')).not.toBeInTheDocument();
    });

    it('zeigt "Upload file" und reicht das gewählte PDF an onUploadPdf weiter', () => {
      const onUploadPdf = vi.fn();
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} onUploadPdf={onUploadPdf} />);
      fireEvent.click(screen.getByTestId('attach-plus-button'));
      expect(screen.getByTestId('attach-menu-upload-pdf')).toHaveTextContent(/PDF/i);

      fireEvent.click(screen.getByTestId('attach-menu-upload-pdf'));
      // Menü schließt sich; das versteckte PDF-Input nimmt die Datei entgegen.
      expect(screen.queryByTestId('attach-menu')).not.toBeInTheDocument();
      const pdf = new File(['%PDF-1.4'], 'lease.pdf', { type: 'application/pdf' });
      const input = screen.getByTestId('pdf-file-input');
      fireEvent.change(input, { target: { files: [pdf] } });
      expect(onUploadPdf).toHaveBeenCalledWith(pdf);
    });

    it('zeigt "Upload file" nicht ohne onUploadPdf-Handler', () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      fireEvent.click(screen.getByTestId('attach-plus-button'));
      expect(screen.queryByTestId('attach-menu-upload-pdf')).not.toBeInTheDocument();
    });
  });

  describe('Drag-and-drop von Dateien ins Eingabefeld', () => {
    // Hilfsobjekt: minimales DataTransfer-Substitut, das jsdom fehlt.
    const dataTransferWith = (files: File[]) => ({
      types: ['Files'],
      files,
      dropEffect: 'none',
    });

    it('zeigt das Drop-Overlay beim Hereinziehen und blendet es beim Verlassen aus', () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      const zone = screen.getByTestId('chat-input-dropzone');
      const dt = dataTransferWith([new File(['x'], 'cat.png', { type: 'image/png' })]);

      fireEvent.dragEnter(zone, { dataTransfer: dt });
      expect(screen.getByTestId('chat-drop-overlay')).toBeInTheDocument();

      fireEvent.dragLeave(zone, { dataTransfer: dt });
      expect(screen.queryByTestId('chat-drop-overlay')).not.toBeInTheDocument();
    });

    it('fügt ein gedropptes Bild als Anhang mit @foto-Alias hinzu', async () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      const zone = screen.getByTestId('chat-input-dropzone');
      const dt = dataTransferWith([new File(['x'], 'cat.png', { type: 'image/png' })]);

      fireEvent.dragEnter(zone, { dataTransfer: dt });
      fireEvent.drop(zone, { dataTransfer: dt });

      expect(await screen.findByTestId('attachment-alias')).toHaveTextContent('@foto1');
      // Overlay verschwindet nach dem Drop
      expect(screen.queryByTestId('chat-drop-overlay')).not.toBeInTheDocument();
    });

    it('ignoriert nicht unterstützte Dateitypen beim Drop', () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      const zone = screen.getByTestId('chat-input-dropzone');
      const dt = dataTransferWith([new File(['x'], 'app.exe', { type: 'application/octet-stream' })]);

      fireEvent.dragEnter(zone, { dataTransfer: dt });
      fireEvent.drop(zone, { dataTransfer: dt });

      expect(screen.queryByTestId('attachment-alias')).not.toBeInTheDocument();
    });

    it('flackert nicht, wenn der Drag über Kind-Elemente wandert (Tiefenzähler)', () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      const zone = screen.getByTestId('chat-input-dropzone');
      const inner = screen.getByTestId('chat-input-shell');
      const dt = dataTransferWith([new File(['x'], 'cat.png', { type: 'image/png' })]);

      fireEvent.dragEnter(zone, { dataTransfer: dt });
      fireEvent.dragEnter(inner, { dataTransfer: dt });
      fireEvent.dragLeave(inner, { dataTransfer: dt });
      // Ein Kind wurde verlassen, die Zone selbst nicht → Overlay bleibt.
      expect(screen.getByTestId('chat-drop-overlay')).toBeInTheDocument();

      fireEvent.dragLeave(zone, { dataTransfer: dt });
      expect(screen.queryByTestId('chat-drop-overlay')).not.toBeInTheDocument();
    });
  });

  describe('Einfügen von Dateien per Strg+V ins Eingabefeld', () => {
    // Hilfsobjekt wie beim Drop: minimales ClipboardData-Substitut für jsdom.
    const clipboardWith = (files: File[], text = '') => ({
      types: files.length > 0 ? ['Files'] : ['text/plain'],
      files,
      getData: () => text,
    });

    it('fügt ein eingefügtes Bild als Anhang mit @foto-Alias hinzu', async () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/ask/i);
      const cd = clipboardWith([new File(['x'], 'shot.png', { type: 'image/png' })]);

      fireEvent.paste(textarea, { clipboardData: cd });

      expect(await screen.findByTestId('attachment-alias')).toHaveTextContent('@foto1');
    });

    it('lässt eine reine Text-Einfügung beim Browser (kein Anhang, Standard nicht verhindert)', () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/ask/i);
      const cd = clipboardWith([], 'hallo');

      const notPrevented = fireEvent.paste(textarea, { clipboardData: cd });

      expect(notPrevented).toBe(true);
      expect(screen.queryByTestId('attachment-alias')).not.toBeInTheDocument();
    });

    it('reicht ein eingefügtes Bild an /branch weiter und räumt den Chip ab (2026-12-11)', async () => {
      const onOpenTopicBranch = vi.fn().mockResolvedValue(undefined);
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} onOpenTopicBranch={onOpenTopicBranch} />);
      const textarea = screen.getByPlaceholderText(/ask/i);
      const file = new File(['x'], 'shot.png', { type: 'image/png' });
      fireEvent.paste(textarea, { clipboardData: clipboardWith([file]) });
      expect(await screen.findByTestId('attachment-alias')).toHaveTextContent('@foto1');

      fireEvent.change(textarea, { target: { value: '/branch Was ist die gelbe Fläche?' } });
      fireEvent.keyDown(textarea, { key: 'Enter' });

      expect(onOpenTopicBranch).toHaveBeenCalledTimes(1);
      const [topic, parentId, attachments] = onOpenTopicBranch.mock.calls[0];
      expect(topic).toBe('Was ist die gelbe Fläche?');
      expect(parentId).toBe(mockChat.id);
      expect(attachments).toHaveLength(1);
      expect(attachments[0].alias).toBe('@foto1');
      expect(attachments[0].file).toBe(file);
      expect(defaultProps.onSendMessage).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.queryByTestId('attachment-alias')).not.toBeInTheDocument());
    });

    it('gibt den Chip zurück, wenn der Zweig nicht geöffnet werden kann', async () => {
      const onOpenTopicBranch = vi.fn().mockRejectedValue(new Error('offline'));
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} onOpenTopicBranch={onOpenTopicBranch} />);
      const textarea = screen.getByPlaceholderText(/ask/i);
      fireEvent.paste(textarea, { clipboardData: clipboardWith([new File(['x'], 'shot.png', { type: 'image/png' })]) });
      await screen.findByTestId('attachment-alias');

      fireEvent.change(textarea, { target: { value: '/branch Thema' } });
      fireEvent.keyDown(textarea, { key: 'Enter' });

      expect(await screen.findByTestId('attachment-alias')).toHaveTextContent('@foto1');
    });

    it('ignoriert nicht unterstützte Dateitypen beim Einfügen', () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/ask/i);
      const cd = clipboardWith([new File(['x'], 'app.exe', { type: 'application/octet-stream' })]);

      fireEvent.paste(textarea, { clipboardData: cd });

      expect(screen.queryByTestId('attachment-alias')).not.toBeInTheDocument();
    });
  });

  describe('Anhang-Alias umbenennen und @-Autocomplete', () => {
    // Hilfsfunktion: simuliert eine vom User ausgewählte Datei.
    const attachFile = (name: string, type: string) => {
      const file = new File(['hello'], name, { type });
      const hiddenInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(hiddenInput, 'files', { value: [file], configurable: true });
      fireEvent.change(hiddenInput);
    };

    it('benennt einen Alias um und aktualisiert auch den Eingabefeld-Text', async () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      attachFile('cat.png', 'image/png');
      // Anfang: @foto1
      const aliasButton = await screen.findByTestId('attachment-alias');
      expect(aliasButton).toHaveTextContent('@foto1');

      // Erst @foto1 ins Eingabefeld einfügen — dann umbenennen.
      const textarea = screen.getByPlaceholderText(/Ask anything/i);
      fireEvent.change(textarea, { target: { value: '@foto1 was ist das?' } });

      fireEvent.click(aliasButton);
      const input = screen.getByTestId('attachment-alias-input') as HTMLInputElement;
      fireEvent.change(input, { target: { value: '@katze' } });
      fireEvent.keyDown(input, { key: 'Enter' });

      // Chip zeigt neuen Namen
      expect(await screen.findByTestId('attachment-alias')).toHaveTextContent('@katze');
      // Eingabefeld wurde mitgezogen
      expect((textarea as HTMLTextAreaElement).value).toBe('@katze was ist das?');
    });

    it('hängt automatisch _2 an, wenn der gewünschte Alias schon existiert', async () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      // Zwei Bilder hochladen → @foto1, @foto2
      attachFile('a.png', 'image/png');
      attachFile('b.png', 'image/png');
      const aliases = await screen.findAllByTestId('attachment-alias');
      expect(aliases.map(a => a.textContent)).toEqual(['@foto1', '@foto2']);

      // @foto2 → @foto1 umbenennen (Konflikt!) → erwartet @foto1_2
      fireEvent.click(aliases[1]);
      const input = screen.getByTestId('attachment-alias-input') as HTMLInputElement;
      fireEvent.change(input, { target: { value: '@foto1' } });
      fireEvent.keyDown(input, { key: 'Enter' });

      const after = await screen.findAllByTestId('attachment-alias');
      expect(after.map(a => a.textContent)).toEqual(['@foto1', '@foto1_2']);
    });

    it('stellt @ vor jedem Alias sicher, auch wenn der User es weglässt', async () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      attachFile('a.png', 'image/png');
      const aliasButton = await screen.findByTestId('attachment-alias');

      fireEvent.click(aliasButton);
      const input = screen.getByTestId('attachment-alias-input') as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'kuh' } });
      fireEvent.keyDown(input, { key: 'Enter' });

      expect(await screen.findByTestId('attachment-alias')).toHaveTextContent('@kuh');
    });

    it('Pfeiltasten + Enter wählen einen Vorschlag, statt die Nachricht zu senden', async () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      attachFile('a.png', 'image/png');
      attachFile('b.png', 'image/png');

      const textarea = screen.getByPlaceholderText(/Ask anything/i) as HTMLTextAreaElement;
      // "@" tippen → Dropdown öffnet sich mit @foto1 / @foto2
      fireEvent.change(textarea, { target: { value: '@' } });
      expect(await screen.findByTestId('mention-item-@foto1')).toBeInTheDocument();

      // Pfeil ↓ → @foto2 wird hervorgehoben
      fireEvent.keyDown(textarea, { key: 'ArrowDown' });
      // Enter → wählt @foto2 in den Text und sendet NICHT
      fireEvent.keyDown(textarea, { key: 'Enter' });

      expect(defaultProps.onSendMessage).not.toHaveBeenCalled();
      expect(textarea.value).toBe('@foto2 ');
    });

    it('Escape schließt das Mention-Dropdown', async () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      attachFile('a.png', 'image/png');

      const textarea = screen.getByPlaceholderText(/Ask anything/i) as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: '@' } });
      expect(await screen.findByTestId('mention-item-@foto1')).toBeInTheDocument();

      fireEvent.keyDown(textarea, { key: 'Escape' });
      expect(screen.queryByTestId('mention-item-@foto1')).not.toBeInTheDocument();
    });
  });

  // Leertaste-Halten IM Eingabefeld = Diktat (kurzer Tipp bleibt ein
  // Leerzeichen) + Enter sendet auch ohne fokussiertes Eingabefeld.
  describe('Leertaste-Diktat im Eingabefeld & globales Enter', () => {
    let getUserMedia: ReturnType<typeof vi.fn>;
    let fetchMock: ReturnType<typeof vi.fn>;

    // Gleiches Fake-Recorder-Muster wie in useVoiceInput.test.ts.
    const recorderFactory: () => PcmRecorder = () => ({
      start: vi.fn(async () => {}),
      stop: vi.fn(async () => ({
        samples: new Float32Array([0.1, 0.2, 0.3]),
        sampleRate: 16000,
      })),
    });

    beforeEach(() => {
      vi.useFakeTimers();
      const fakeTrack = { stop: vi.fn() };
      getUserMedia = vi.fn(async () => ({ getTracks: () => [fakeTrack] }));
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia },
      });
      fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ text: 'hallo welt' }) }));
      vi.stubGlobal('fetch', fetchMock);
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      delete (navigator as { mediaDevices?: MediaDevices }).mediaDevices;
    });

    const renderWithVoice = () =>
      render(
        <ChatArea
          chat={mockChat}
          loading={false}
          {...defaultProps}
          voiceRecorderFactory={recorderFactory}
        />
      );

    it('startet das Diktat, wenn die Leertaste im Eingabefeld gehalten wird', async () => {
      renderWithVoice();
      const textarea = screen.getByTestId('chat-textarea');
      textarea.focus();

      fireEvent.keyDown(textarea, { key: ' ', code: 'Space' });
      await act(async () => { await vi.advanceTimersByTimeAsync(350); });

      expect(getUserMedia).toHaveBeenCalled();
      expect(screen.getByTestId('voice-waveform-row')).toBeInTheDocument();

      fireEvent.keyUp(textarea, { key: ' ', code: 'Space' });
      await act(async () => { await vi.advanceTimersByTimeAsync(10); });
      expect(screen.queryByTestId('voice-waveform-row')).not.toBeInTheDocument();
    });

    it('ein kurzer Leertasten-Tipp startet KEIN Diktat', async () => {
      renderWithVoice();
      const textarea = screen.getByTestId('chat-textarea');
      textarea.focus();

      fireEvent.keyDown(textarea, { key: ' ', code: 'Space' });
      await act(async () => { await vi.advanceTimersByTimeAsync(100); });
      fireEvent.keyUp(textarea, { key: ' ', code: 'Space' });
      await act(async () => { await vi.advanceTimersByTimeAsync(1000); });

      expect(getUserMedia).not.toHaveBeenCalled();
    });

    // Senden-Knopf während der Aufnahme = Diktat beenden + abschicken, sobald
    // das Transkript steht (Nutzerwunsch 2026-11-20). Prüft Verhalten UND
    // Gestaltung: der Knopf bleibt offen, zeigt den Ring (aria-busy) und
    // kehrt danach zum Pfeil zurück.
    it('Klick auf Senden während der Aufnahme stoppt das Diktat und sendet das Transkript', async () => {
      let resolveFetch!: (v: unknown) => void;
      fetchMock.mockImplementation(() => new Promise(r => { resolveFetch = r; }));
      renderWithVoice();
      const textarea = screen.getByTestId('chat-textarea');
      textarea.focus();

      // Aufnahme per Mikrofon-Knopf starten — Eingabefeld ist leer.
      fireEvent.click(screen.getByTestId('mic-button'));
      await act(async () => { await vi.advanceTimersByTimeAsync(10); });
      expect(screen.getByTestId('voice-waveform-row')).toBeInTheDocument();
      const send = screen.getByTestId('send-button');
      expect(send).not.toBeDisabled();

      // Senden klicken: Aufnahme endet, Transkription läuft, Knopf dreht.
      fireEvent.click(send);
      await act(async () => { await vi.advanceTimersByTimeAsync(10); });
      expect(screen.queryByTestId('voice-waveform-row')).not.toBeInTheDocument();
      // One transcription (the warm-up POST /api/transcribe/warm is a second fetch).
      expect(fetchMock.mock.calls.filter((c) => c[0] === '/api/transcribe')).toHaveLength(1);
      expect(defaultProps.onSendMessage).not.toHaveBeenCalled();
      expect(screen.getByTestId('send-button')).toHaveAttribute('aria-busy', 'true');
      expect(screen.getByTestId('send-button').querySelector('.animate-spin')).not.toBeNull();
      // Ein Ring pro Arbeit: das Mikrofon dreht NICHT zusätzlich.
      expect(screen.getByTestId('mic-button').querySelector('.animate-spin')).toBeNull();

      await act(async () => {
        resolveFetch({ ok: true, json: async () => ({ text: 'hallo welt' }) });
        await vi.advanceTimersByTimeAsync(10);
      });
      expect(defaultProps.onSendMessage).toHaveBeenCalledTimes(1);
      expect((defaultProps.onSendMessage as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe('hallo welt');
      expect(screen.getByTestId('send-button')).not.toHaveAttribute('aria-busy', 'true');
      expect(screen.getByTestId('send-button').querySelector('.animate-spin')).toBeNull();
    });

    it('Enter während der Transkription sendet, sobald das Transkript da ist', async () => {
      let resolveFetch!: (v: unknown) => void;
      fetchMock.mockImplementation(() => new Promise(r => { resolveFetch = r; }));
      renderWithVoice();
      const textarea = screen.getByTestId('chat-textarea');
      textarea.focus();

      // Halten → Diktat, Loslassen → Transkription läuft (fetch hängt noch)
      fireEvent.keyDown(textarea, { key: ' ', code: 'Space' });
      await act(async () => { await vi.advanceTimersByTimeAsync(350); });
      fireEvent.keyUp(textarea, { key: ' ', code: 'Space' });
      await act(async () => { await vi.advanceTimersByTimeAsync(10); });
      expect(fetchMock.mock.calls.filter((c) => c[0] === '/api/transcribe')).toHaveLength(1);

      // Enter jetzt = Senden vormerken, noch nichts abschicken
      fireEvent.keyDown(textarea, { key: 'Enter' });
      expect(defaultProps.onSendMessage).not.toHaveBeenCalled();

      await act(async () => {
        resolveFetch({ ok: true, json: async () => ({ text: 'hallo welt' }) });
        await vi.advanceTimersByTimeAsync(10);
      });
      expect(defaultProps.onSendMessage).toHaveBeenCalledWith('hallo welt', [], undefined, null);
    });

    it('Enter sendet auch, wenn das Eingabefeld nicht fokussiert ist', async () => {
      renderWithVoice();
      const textarea = screen.getByTestId('chat-textarea') as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: 'Hallo!' } });
      textarea.blur();

      fireEvent.keyDown(document.body, { key: 'Enter' });
      await act(async () => { await vi.advanceTimersByTimeAsync(10); });
      expect(defaultProps.onSendMessage).toHaveBeenCalledWith('Hallo!', [], undefined, null);
    });

    it('Enter auf einem fokussierten Button sendet NICHT (nativer Klick gewinnt)', async () => {
      renderWithVoice();
      const textarea = screen.getByTestId('chat-textarea') as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: 'Hallo!' } });

      const button = screen.getByTestId('attach-plus-button');
      button.focus();
      fireEvent.keyDown(button, { key: 'Enter' });

      expect(defaultProps.onSendMessage).not.toHaveBeenCalled();
    });
  });

  // ─── YouTube Transcript (ADR-0005) ────────────────────────────────────────

  describe('YouTube Transcript im Plus-Menü', () => {
    it('zeigt den Menüpunkt nur mit onOpenYouTubeSearch und öffnet das Modal darüber', () => {
      const onOpenYouTubeSearch = vi.fn();
      render(
        <ChatArea
          chat={mockChat}
          loading={false}
          {...defaultProps}
          onOpenYouTubeSearch={onOpenYouTubeSearch}
        />,
      );

      fireEvent.click(screen.getByTestId('attach-plus-button'));
      const item = screen.getByTestId('attach-menu-youtube-transcript');
      expect(item).toHaveTextContent('YouTube Transcript');

      fireEvent.click(item);
      expect(onOpenYouTubeSearch).toHaveBeenCalled();
      // Menü schließt nach der Auswahl.
      expect(screen.queryByTestId('attach-menu')).not.toBeInTheDocument();
    });

    it('versteckt den Menüpunkt ohne onOpenYouTubeSearch', () => {
      render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
      fireEvent.click(screen.getByTestId('attach-plus-button'));
      expect(screen.queryByTestId('attach-menu-youtube-transcript')).not.toBeInTheDocument();
    });

  });
});

// ─── Geführter Leerzustand (ADR-0008, Grill 12b) ─────────────────────────────

describe('ChatArea – Hinweisstreifen steht über dem Composer', () => {
  it('rendert den Streifen und die Composer-Zeile', () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} firstRun />);
    expect(screen.getByTestId('first-run-strip')).toBeInTheDocument();
    // Since O2 (2026-08-15) the strip sits ABOVE the composer instead of
    // replacing it: the user can type, attach and dictate before setting up
    // anything, and only sending is locked.
    expect(screen.getByTestId('chat-textarea')).toBeInTheDocument();
    // Die alte Drei-Wege-Karte ist am 2026-08-22 entfernt worden — sie stand
    // nach dem O2-Umbau weiter ÜBER dem Streifen, also beide Designs zugleich.
    expect(screen.queryByTestId('cloud-setup-notice')).not.toBeInTheDocument();
  });

  it('rendert ohne firstRun die normale Composer-Zeile', () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
    expect(screen.getByTestId('chat-textarea')).toBeInTheDocument();
    expect(screen.queryByTestId('first-run-strip')).not.toBeInTheDocument();
  });
});

describe('Scroll-Verhalten während der Antwort (2026-08-06)', () => {
  // Der Blick bleibt bei der Frage: kein Mitlaufen mit dem wachsenden Text.
  // In jsdom gibt es kein Layout — geprüft wird deshalb, WELCHE Sprünge
  // ausgelöst werden: scrollIntoView (ans Ende) nur beim Öffnen eines Chats,
  // nie beim Nachwachsen der Antwort.
  // Typed to the DOM signature: vitest 4's bare vi.fn() is a
  // Mock<Procedure | Constructable>, which no longer satisfies
  // scrollIntoView's call signature.
  let scrollIntoView: Mock<typeof window.HTMLElement.prototype.scrollIntoView>;
  let original: typeof window.HTMLElement.prototype.scrollIntoView;

  beforeEach(() => {
    scrollIntoView = vi.fn<typeof window.HTMLElement.prototype.scrollIntoView>();
    original = window.HTMLElement.prototype.scrollIntoView;
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
  });

  afterEach(() => {
    window.HTMLElement.prototype.scrollIntoView = original;
  });

  const withAnswer = (text: string): ChatDetail => ({
    ...mockChat,
    messages: [
      mockChat.messages[0],
      { ...mockChat.messages[1], content: text },
    ],
  });

  it('springt beim Öffnen eines Chats an die neueste Nachricht', () => {
    render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it('scrollt nicht mit, während die Antwort wächst', () => {
    const { rerender } = render(
      <ChatArea chat={withAnswer('Hi')} loading={false} {...defaultProps} streaming />,
    );
    scrollIntoView.mockClear();

    rerender(<ChatArea chat={withAnswer('Hi! How')} loading={false} {...defaultProps} streaming />);
    rerender(<ChatArea chat={withAnswer('Hi! How can I help?')} loading={false} {...defaultProps} streaming />);

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('zeigt den Sprung-Knopf, sobald eine neue Frage verankert wurde', async () => {
    const { rerender } = render(<ChatArea chat={mockChat} loading={false} {...defaultProps} />);
    const withNewQuestion: ChatDetail = {
      ...mockChat,
      messages: [
        ...mockChat.messages,
        { id: 'm3', chat_id: '1', role: 'user', content: 'Und warum?', created_at: new Date().toISOString() },
      ],
    };
    rerender(<ChatArea chat={withNewQuestion} loading={false} {...defaultProps} streaming />);
    await waitFor(() => expect(screen.getByLabelText(/scroll to latest/i)).toBeInTheDocument());
  });
});

// Nutzerreport 2026-08-10 + design/mockup-composer-narrow.html §02, Variante A:
// In einer schmalen Spalte belegten Mikro, Modell-Chip und Senden-Knopf ~290 px
// derselben Zeile, und das Textfeld — das einzige Element mit flex-1 min-w-0 —
// schrumpfte auf vier Zeichen. Unter 30rem klappt der Composer darum in zwei
// Zeilen: Text über die ganze Breite, Steuerung darunter.
describe('Composer in schmaler Spalte (Variante A)', () => {
  const props = {
    chat: mockChat,
    loading: false,
    streaming: false,
    onSendMessage: vi.fn().mockResolvedValue(undefined),
    onWordRightClick: vi.fn(),
    onSelectChat: vi.fn(),
  };

  it('legt Text und Steuerung unter 30rem auf zwei Zeilen', () => {
    render(<ChatArea {...props} />);
    const box = screen.getByTestId('composer-box');
    // Der Umbruch selbst: die Box darf umbrechen, und der Textblock nimmt die
    // ganze Zeile — alles Übrige rutscht dadurch auf Zeile zwei.
    expect(box).toHaveClass('@max-[30rem]:flex-wrap');
    const textBlock = screen.getByTestId('composer-text-block');
    expect(textBlock).toHaveClass('@max-[30rem]:basis-full');
    // order-first: im DOM steht der Plus-Knopf VOR dem Text, sichtbar muss der
    // Text aber die erste Zeile sein.
    expect(textBlock).toHaveClass('@max-[30rem]:order-first');
  });

  // Seit 2026-08-26 löst auch mehrzeiliger Text den Umbruch aus — die Breite
  // der Spalte allein reichte nicht: in einer 672 px breiten Spalte lief der
  // umgebrochene Text bis an Mikrofon und Senden-Knopf heran (Nutzerreport mit
  // Screenshot). jsdom rechnet kein Layout, also wird scrollHeight gesetzt —
  // genau der Wert, den autosizeTextarea misst.
  const typeWithHeight = (textarea: HTMLTextAreaElement, value: string, scrollHeight: number) => {
    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, value: scrollHeight });
    fireEvent.change(textarea, { target: { value } });
  };

  // jsdom rechnet kein Layout: clientWidth ist überall 0. Ohne messbare
  // Referenzbreite behält der Composer bewusst seine letzte Entscheidung
  // (sonst wäre er zurück in der Rückkopplung), also müssen die Tests, die
  // den Wechsel prüfen, dem Block eine Breite geben.
  const giveLayout = (textBlockWidth: number, rowWidth: number) => {
    const textBlock = screen.getByTestId('composer-text-block');
    Object.defineProperty(textBlock, 'clientWidth', { configurable: true, value: textBlockWidth });
    if (textBlock.parentElement) {
      Object.defineProperty(textBlock.parentElement, 'clientWidth', { configurable: true, value: rowWidth });
    }
  };

  it('bricht auch in einer breiten Spalte um, sobald der Text zweizeilig wird', () => {
    render(<ChatArea {...props} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i) as HTMLTextAreaElement;
    const box = screen.getByTestId('composer-box');
    const textBlock = screen.getByTestId('composer-text-block');

    // Einzeilig: die Pille bleibt rund, die Steuerung steht daneben.
    expect(box).toHaveClass('rounded-full');
    expect(box).not.toHaveClass('flex-wrap');

    typeWithHeight(textarea, 'Eine Frage, die über zwei Zeilen läuft.', 92);

    expect(box).toHaveAttribute('data-multiline', 'true');
    expect(box).toHaveClass('flex-wrap');
    expect(box).toHaveClass('rounded-3xl');
    expect(box).not.toHaveClass('rounded-full');
    // Der Text nimmt die ganze Zeile, die Symbole rutschen darunter.
    expect(textBlock).toHaveClass('basis-full');
    expect(textBlock).toHaveClass('order-first');
  });

  it('schwingt nicht, wenn der Text bei breitem Feld einzeilig und bei schmalem zweizeilig wäre', () => {
    // Der ausgelieferte Fehler vom 2026-08-26 (Nutzerreport: "Eingabefeld
    // vergrößert und verkleinert sehr schnell"): gemessen wurde die Höhe bei
    // der AKTUELLEN Breite. Umbruch verbreitert das Feld 518 → 650, der Text
    // passt dann in eine Zeile, der Umbruch fällt weg, bei 518 braucht er
    // wieder zwei — endlos. jsdom rechnet kein Layout, also wird hier genau
    // diese Breitenabhängigkeit nachgebaut: unter 600 px zweizeilig, darüber
    // einzeilig. Genau der Text, der vorher nie zur Ruhe kam.
    render(<ChatArea {...props} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i) as HTMLTextAreaElement;
    const box = screen.getByTestId('composer-box');

    Object.defineProperty(textarea, 'scrollHeight', {
      configurable: true,
      get() {
        const forced = parseFloat(this.style.width || '');
        // Ohne erzwungene Messbreite gilt die Breite des Blocks: umgebrochen
        // ist er breit, sonst schmal.
        const width = Number.isFinite(forced)
          ? forced
          : (box.getAttribute('data-multiline') === 'true' ? 650 : 518);
        return width < 600 ? 92 : 44;
      },
    });

    let flips = 0;
    const observer = new MutationObserver(() => { flips++; });
    observer.observe(box, { attributes: true, attributeFilter: ['data-multiline'] });
    fireEvent.change(textarea, { target: { value: 'genau die kritische Länge' } });
    observer.disconnect();

    // Einmal umbrechen ist richtig — und dann Ruhe. Vorher lief das endlos.
    expect(flips).toBeLessThanOrEqual(1);
    expect(box).toHaveAttribute('data-multiline', 'true');
    expect(box).toHaveClass('flex-wrap');
  });

  it('nimmt den Umbruch zurück, wenn der Text wieder auf eine Zeile schrumpft', () => {
    render(<ChatArea {...props} />);
    const textarea = screen.getByPlaceholderText(/Ask anything/i) as HTMLTextAreaElement;
    const box = screen.getByTestId('composer-box');

    // Einzeilig sind 518 von 650 px für den Text da — die 132 px Differenz
    // sind die Steuerung, und genau die ist die Referenz für später.
    giveLayout(518, 650);

    typeWithHeight(textarea, 'lang genug für zwei Zeilen', 92);
    expect(box).toHaveClass('flex-wrap');

    // Umgebrochen nimmt der Block die ganze Reihe; gemessen wird trotzdem
    // gegen 650 - 132 = 518.
    giveLayout(650, 650);
    typeWithHeight(textarea, 'kurz', 44);
    expect(box).not.toHaveAttribute('data-multiline');
    expect(box).toHaveClass('rounded-full');
    expect(box).not.toHaveClass('flex-wrap');
  });

  it('rundet die Box im zweizeiligen Zustand ab statt voll (rounded-full passt nur zu einer Zeile)', () => {
    render(<ChatArea {...props} />);
    expect(screen.getByTestId('composer-box')).toHaveClass('@max-[30rem]:rounded-3xl');
  });

  it('blendet das Mikrofon nicht mehr aus — im zweizeiligen Composer kostet es keine Textbreite', () => {
    // Der Knopf erscheint nur mit verfügbarem Mikrofon; jsdom hat keins, also
    // wird mediaDevices für diesen einen Test vorgetäuscht.
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn() },
    });
    try {
      render(<ChatArea {...props} />);
      expect(screen.getByTestId('mic-button').className).not.toMatch(/@max-\[24rem\]:hidden/);
    } finally {
      delete (navigator as { mediaDevices?: MediaDevices }).mediaDevices;
    }
  });

  it('schiebt den Senden-Knopf in der Steuerzeile nach rechts', () => {
    render(<ChatArea {...props} />);
    // Leeres Feld → der Senden-Pfeil steht (kein Stop-Zustand).
    const send = screen.getByLabelText('Send');
    expect(send).toHaveClass('@max-[30rem]:ml-auto');
  });
});

// Nutzerreport 2026-08-10 (zweiter Teil): in der schmalen Spalte erschien eine
// HORIZONTALE Scrollleiste über der ganzen Nachrichtenliste. Ursache: die
// Antwort-Blase war auf maxWidth 46rem ABSOLUT begrenzt, nicht auf die Spalte.
// Eine Markdown-Tabelle wuchs damit auf 519 px in einer 253 px breiten Spalte
// und schob die gesamte Liste seitwärts — obwohl Tabellen, Code-Blöcke und
// Display-Formeln je einen eigenen overflow-x-auto-Container haben. Der greift
// nur, wenn der Vorfahre überhaupt begrenzt ist.
describe('Antwort-Blase überläuft die Spalte nicht (2026-08-10)', () => {
  const tableChat: ChatDetail = {
    ...mockChat,
    messages: [
      { id: 'm1', chat_id: '1', role: 'user', content: 'Zeig mir eine Tabelle', created_at: new Date().toISOString() },
      {
        id: 'm2', chat_id: '1', role: 'assistant',
        content: '| Schicht | Rechenintensität | Analogie aus dem Alltag |\n| --- | --- | --- |\n| Lookup-Tabelle | O(1) | Griff ins Regal |',
        created_at: new Date().toISOString(),
      },
    ],
  };

  it('begrenzt die Blase auf die Spaltenbreite statt auf 46rem absolut', () => {
    render(
      <ChatArea
        chat={tableChat}
        loading={false}
        streaming={false}
        onSendMessage={vi.fn().mockResolvedValue(undefined)}
        onWordRightClick={vi.fn()}
        onSelectChat={vi.fn()}
      />,
    );
    const table = screen.getByRole('table');
    const prose = table.closest('.prose') as HTMLElement;
    expect(prose).not.toBeNull();
    // min(): das Lesemaß von 46rem bleibt auf breiten Spalten, aber die Spalte
    // gewinnt, sobald sie schmaler ist.
    expect(prose.style.maxWidth).toBe('min(46rem, 100%)');
  });

  it('lässt die Tabelle in ihrem eigenen Container scrollen', () => {
    render(
      <ChatArea
        chat={tableChat}
        loading={false}
        streaming={false}
        onSendMessage={vi.fn().mockResolvedValue(undefined)}
        onWordRightClick={vi.fn()}
        onSelectChat={vi.fn()}
      />,
    );
    const table = screen.getByRole('table');
    expect(table.parentElement).toHaveClass('overflow-x-auto');
  });
});
