'use client';

import Link from 'next/link';
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  Maximize2,
  MessageCircle,
  Minimize2,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import {
  buildChatApiRequestBody,
  CHAT_PRIVACY_NOTICE,
  CHAT_WIDGET_CONSULTATION_PATH,
  CHAT_WIDGET_MAX_MESSAGE_LENGTH,
  CHAT_WIDGET_MAX_STORED_MESSAGES,
  CHAT_WIDGET_REQUEST_TIMEOUT_MS,
  CHAT_WIDGET_SESSION_TTL_MS,
  classifyChatFetchError,
  createWelcomeMessage,
  loadChatSession,
  parseChatApiResponse,
  resetChatSession,
  sanitizeConsultationUrl,
  saveChatSession,
  validateChatDraft,
  type ChatSessionStorageRecord,
  type ChatUiMessage,
  type StorageLike,
} from '@/components/chat/chat-client';

interface ComposerErrorState {
  message: string;
  suggestConsultation: boolean;
  consultationUrl: string;
  showResetAction?: boolean;
}

function getBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function createMessageId(prefix: 'user' | 'bot'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [session, setSession] = useState<ChatSessionStorageRecord | null>(null);
  const [pendingUserMessage, setPendingUserMessage] =
    useState<ChatUiMessage | null>(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [composerError, setComposerError] =
    useState<ComposerErrorState | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);

  const baseMessages = session?.messages ?? [createWelcomeMessage()];
  const displayedMessages = pendingUserMessage
    ? [...baseMessages, pendingUserMessage]
    : baseMessages;
  const hasUserMessages = displayedMessages.some(
    (msg) => msg.sender === 'user'
  );

  const trimmedLength = input.trim().length;
  const isOverLimit = trimmedLength > CHAT_WIDGET_MAX_MESSAGE_LENGTH;
  const draftCheck = isOverLimit ? validateChatDraft(input) : null;
  const overLimitMessage =
    draftCheck && !draftCheck.ok && draftCheck.code === 'TOO_LONG'
      ? draftCheck.message
      : null;

  const activeAlertMessage = overLimitMessage ?? composerError?.message ?? null;
  const showAlertConsultationLink =
    !overLimitMessage && Boolean(composerError?.suggestConsultation);
  const alertConsultationUrl =
    composerError?.consultationUrl ?? CHAT_WIDGET_CONSULTATION_PATH;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [isOpen, displayedMessages.length, isLoading]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    inputRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setIsExpanded(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  function handleOpen() {
    const loadedSession = session ?? loadChatSession(getBrowserStorage());
    setSession(loadedSession);
    setIsOpen(true);
  }

  function handleClose() {
    setIsOpen(false);
    setIsExpanded(false);
  }

  function handleResetConversation() {
    if (isLoading) {
      return;
    }
    const freshSession = resetChatSession(getBrowserStorage());
    setSession(freshSession);
    setPendingUserMessage(null);
    setComposerError(null);
    inputRef.current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLoading) {
      return;
    }

    const validation = validateChatDraft(input);
    if (!validation.ok) {
      if (validation.code === 'TOO_LONG') {
        inputRef.current?.focus();
      }
      return;
    }

    const storage = getBrowserStorage();
    const activeSession = session ?? loadChatSession(storage);
    if (!session) {
      setSession(activeSession);
    }

    const requestBody = buildChatApiRequestBody({
      message: validation.trimmed,
      sessionId: activeSession.sessionId,
      messages: activeSession.messages,
    });

    const userMessage: ChatUiMessage = {
      id: createMessageId('user'),
      sender: 'user',
      content: validation.trimmed,
    };

    setPendingUserMessage(userMessage);
    setComposerError(null);
    setInput('');
    setIsLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, CHAT_WIDGET_REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify(requestBody),
      });

      const rawBody: unknown = await response.json().catch(() => null);
      const parsed = parseChatApiResponse(
        response.status,
        rawBody,
        activeSession.sessionId
      );

      if (!isMountedRef.current) {
        return;
      }

      if (!parsed.ok) {
        setPendingUserMessage(null);
        setInput(validation.trimmed);
        setComposerError({
          message: parsed.message,
          suggestConsultation: parsed.suggestConsultation,
          consultationUrl: sanitizeConsultationUrl(parsed.consultationUrl),
          showResetAction:
            parsed.kind === 'rate_limited' &&
            parsed.limitType === 'per_session',
        });
        inputRef.current?.focus();
        return;
      }

      const botMessage: ChatUiMessage = {
        id: createMessageId('bot'),
        sender: 'bot',
        content: parsed.reply,
        outcome: parsed.outcome,
        suggestConsultation: parsed.suggestConsultation,
        consultationUrl: parsed.consultationUrl,
      };

      const sessionRotated = parsed.sessionId !== activeSession.sessionId;
      const now = Date.now();
      const updatedSession: ChatSessionStorageRecord = {
        ...activeSession,
        sessionId: parsed.sessionId,
        createdAt: sessionRotated ? now : activeSession.createdAt,
        expiresAt: sessionRotated
          ? now + CHAT_WIDGET_SESSION_TTL_MS
          : activeSession.expiresAt,
        messages: [...activeSession.messages, userMessage, botMessage].slice(
          -CHAT_WIDGET_MAX_STORED_MESSAGES
        ),
      };

      saveChatSession(storage, updatedSession);
      setSession(updatedSession);
      setPendingUserMessage(null);
      setComposerError(null);
    } catch (error) {
      if (!isMountedRef.current) {
        return;
      }
      const classified = classifyChatFetchError(error);
      setPendingUserMessage(null);
      setInput(validation.trimmed);
      setComposerError({
        message: classified.message,
        suggestConsultation: classified.suggestConsultation,
        consultationUrl: classified.consultationUrl,
      });
      inputRef.current?.focus();
    } finally {
      window.clearTimeout(timeoutId);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }

  return (
    <div className="fixed right-4 bottom-4 z-50 sm:right-5 sm:bottom-5">
      {isOpen ? (
        <div
          id="global-link-chat-panel"
          role="dialog"
          aria-label="Tư vấn AI Global Link"
          className={`glass-panel glass-lift fixed inset-x-3 bottom-3 z-50 flex h-[min(calc(100dvh-1.5rem),560px)] flex-col overflow-hidden rounded-3xl transition-[width,height] duration-200 sm:static ${
            isExpanded
              ? 'sm:h-[min(calc(100dvh-2.5rem),760px)] sm:w-[min(calc(100vw-2.5rem),640px)]'
              : 'sm:h-[min(calc(100dvh-2.5rem),540px)] sm:w-[388px]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#1f3a68] to-[#294a82] px-4 py-3.5 text-white">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-[-0.01em] sm:text-base">
                Tư vấn AI Global Link
              </p>
              <p className="truncate text-xs text-white/80">
                Hỗ trợ khóa học, học phí &amp; lịch khai giảng
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {hasUserMessages && (
                <button
                  type="button"
                  onClick={handleResetConversation}
                  disabled={isLoading}
                  aria-label="Bắt đầu cuộc trò chuyện mới"
                  title="Cuộc trò chuyện mới"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                aria-label={isExpanded ? 'Thu nhỏ khung chat' : 'Mở rộng khung chat'}
                aria-pressed={isExpanded}
                title={isExpanded ? 'Thu nhỏ' : 'Mở rộng'}
                className="hidden h-9 w-9 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white sm:inline-flex"
              >
                {isExpanded ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Đóng khung chat"
                title="Đóng"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            role="log"
            aria-live="polite"
            className="flex-1 space-y-3 overflow-y-auto bg-[#eceef3]/60 p-4"
          >
            {displayedMessages.map((msg) => {
              const isUser = msg.sender === 'user';
              const isFallback = msg.outcome === 'fallback_error';
              const targetUrl = sanitizeConsultationUrl(msg.consultationUrl);
              const ctaLabel = isFallback
                ? 'Đến biểu mẫu tư vấn'
                : 'Liên hệ nhân viên';

              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      isUser
                        ? 'bg-[var(--primary)] text-white shadow-[0_6px_16px_var(--primary-soft)]'
                        : isFallback
                          ? 'border border-[#b07708]/25 bg-[#b07708]/12 text-[var(--foreground)]'
                          : 'border border-[var(--border)] bg-white/90 text-[var(--foreground)] shadow-xs'
                    }`}
                  >
                    {isFallback && (
                      <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--warning-text)]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>Trợ lý AI đang gián đoạn</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap break-words">
                      {msg.content}
                    </p>
                    {!isUser && msg.suggestConsultation && (
                      <div className="mt-2.5 border-t border-[var(--border)] pt-2">
                        <Link
                          href={targetUrl}
                          onClick={handleClose}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] underline underline-offset-4 hover:text-[var(--primary-hover)]"
                        >
                          <span>{ctaLabel}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div role="status" className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border)] bg-white/90 px-3.5 py-2.5 text-sm text-[var(--muted-foreground)] shadow-xs">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
                  <span>Đang trả lời...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="space-y-2 border-t border-[var(--border)] bg-white/80 px-3.5 pt-2.5 pb-3.5 backdrop-blur-md">
            {activeAlertMessage && (
              <div
                id="chat-composer-alert"
                role="alert"
                className="rounded-xl border border-[#b07708]/25 bg-[#b07708]/12 px-3 py-2 text-xs leading-relaxed text-[#694204]"
              >
                <p>{activeAlertMessage}</p>
                {(showAlertConsultationLink ||
                  (!overLimitMessage && composerError?.showResetAction)) && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    {showAlertConsultationLink && (
                      <Link
                        href={alertConsultationUrl}
                        onClick={handleClose}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] underline underline-offset-4 hover:text-[var(--primary-hover)]"
                      >
                        <span>Đến biểu mẫu tư vấn</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                    {!overLimitMessage && composerError?.showResetAction && (
                      <button
                        type="button"
                        onClick={handleResetConversation}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--foreground)] underline underline-offset-4 hover:text-[var(--primary)]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Bắt đầu cuộc trò chuyện mới</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <Link
                href={CHAT_WIDGET_CONSULTATION_PATH}
                onClick={handleClose}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--foreground)] underline underline-offset-4 hover:text-[var(--primary)]"
              >
                <span>Liên hệ nhân viên</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <span
                className={`text-xs tabular-nums ${
                  isOverLimit
                    ? 'font-semibold text-[var(--danger)]'
                    : 'text-[var(--muted-foreground)]'
                }`}
              >
                {trimmedLength}/{CHAT_WIDGET_MAX_MESSAGE_LENGTH}
              </span>
            </div>

            <p
              id="chat-privacy-notice"
              className="text-xs leading-relaxed text-[var(--muted-foreground)]"
            >
              {CHAT_PRIVACY_NOTICE}
            </p>

            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <label htmlFor="chat-widget-input" className="sr-only">
                Nhập câu hỏi của bạn
              </label>
              <input
                id="chat-widget-input"
                ref={inputRef}
                type="text"
                value={input}
                disabled={isLoading}
                onChange={(event) => {
                  setInput(event.target.value);
                  if (composerError) {
                    setComposerError(null);
                  }
                }}
                placeholder="Nhập câu hỏi của bạn…"
                aria-invalid={isOverLimit || undefined}
                aria-describedby={
                  activeAlertMessage
                    ? 'chat-composer-alert chat-privacy-notice'
                    : 'chat-privacy-notice'
                }
                className={`min-w-0 flex-1 rounded-full border bg-white/90 px-4 py-2 text-sm text-[var(--foreground)] outline-none transition-all placeholder:text-[var(--foreground)]/45 focus:bg-white focus:ring-3 disabled:bg-white/50 disabled:text-[var(--muted-foreground)] ${
                  isOverLimit
                    ? 'border-[var(--danger)]/70 focus:border-[var(--danger)] focus:ring-[var(--danger)]/15'
                    : 'border-[var(--input)] focus:border-[var(--primary)] focus:ring-[var(--primary)]/15'
                }`}
              />
              <button
                type="submit"
                disabled={isLoading || trimmedLength === 0 || isOverLimit}
                aria-label="Gửi tin nhắn"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-white shadow-[0_6px_14px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:bg-[#1a2130]/15 disabled:text-[var(--muted-foreground)] disabled:shadow-none"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleOpen}
          aria-label="Mở tư vấn AI Global Link"
          aria-expanded={false}
          aria-controls="global-link-chat-panel"
          className="inline-flex items-center gap-2 rounded-full bg-[var(--primary)] px-4 py-3 text-sm font-semibold text-white shadow-[var(--glass-edge),0_14px_32px_var(--primary-soft)] transition-all hover:scale-105 hover:bg-[var(--primary-hover)]"
        >
          <MessageCircle className="h-5 w-5" />
          <span>Tư vấn AI</span>
        </button>
      )}
    </div>
  );
}
