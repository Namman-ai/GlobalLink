'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Info, MessageCircle, Send, X } from 'lucide-react';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  isError?: boolean;
}

const MAX_MESSAGE_LENGTH = 500;
const REQUEST_TIMEOUT_MS = 20000;

const SUGGESTED_QUESTIONS = [
  'Trung tâm có những khóa học nào?',
  'Học phí khóa IELTS bao nhiêu?',
  'Lớp nào đang tuyển sinh?',
];

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'welcome',
    sender: 'assistant',
    text: 'Xin chào! Tôi là trợ lý AI của Trung tâm Anh ngữ Global Link. Bạn cần tư vấn khóa học, lịch khai giảng, học phí hay số chỗ còn lại?',
  },
];

export function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages, isLoading]);

  async function sendMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${prev.length}`,
          sender: 'assistant',
          text: `Câu hỏi tối đa ${MAX_MESSAGE_LENGTH} ký tự. Bạn vui lòng rút gọn lại nhé.`,
          isError: true,
        },
      ]);
      return;
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `user-${prev.length}`,
        sender: 'user',
        text: trimmed,
      },
    ]);
    setInput('');
    setIsLoading(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };

      if (!response.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `error-${prev.length}`,
            sender: 'assistant',
            text:
              data.error ??
              'Dịch vụ tư vấn tự động đang tạm gián đoạn. Bạn vui lòng thử lại sau hoặc gửi biểu mẫu yêu cầu tư vấn.',
            isError: true,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${prev.length}`,
          sender: 'assistant',
          text:
            data.reply ??
            'Hiện tôi chưa thể tạo câu trả lời phù hợp. Bạn vui lòng gửi biểu mẫu yêu cầu tư vấn để được hỗ trợ.',
        },
      ]);
    } catch (error) {
      const isTimeout =
        error instanceof Error && error.name === 'AbortError';

      setMessages((prev) => [
        ...prev,
        {
          id: `error-${prev.length}`,
          sender: 'assistant',
          text: isTimeout
            ? 'Yêu cầu phản hồi quá lâu. Bạn vui lòng thử lại hoặc gửi biểu mẫu yêu cầu tư vấn để nhân viên hỗ trợ trực tiếp.'
            : 'Không thể kết nối máy chủ tư vấn. Bạn vui lòng thử lại sau hoặc gửi biểu mẫu yêu cầu tư vấn.',
          isError: true,
        },
      ]);
    } finally {
      clearTimeout(timeoutId);
      setIsLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(input);
  }

  return (
    <div className="fixed right-4 bottom-4 z-50 sm:right-5 sm:bottom-5">
      {isOpen ? (
        <div
          role="dialog"
          aria-label="Khung chat tư vấn AI Global Link"
          className="flex h-[520px] max-h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] max-w-96 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-blue-600 px-4 py-3 text-white">
            <div>
              <p className="text-sm font-semibold">Tư vấn AI Global Link</p>
              <p className="text-xs text-blue-100">
                Hỗ trợ thông tin khóa học &amp; tuyển sinh 24/7
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Đóng khung chat"
              className="rounded-lg p-1.5 text-blue-100 transition-colors hover:bg-blue-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Thông báo lưu hội thoại 30 ngày & bảo vệ dữ liệu cá nhân (BR18, TC27) */}
          <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
            <p>
              Nội dung trò chuyện có thể được lưu tối đa{' '}
              <strong>30 ngày</strong> để cải thiện dịch vụ. Vui lòng{' '}
              <strong>không nhập thông tin cá nhân</strong> hoặc thông tin nhạy
              cảm (SĐT, email, CCCD).
            </p>
          </div>

          {/* Danh sách tin nhắn */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.sender === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap ${
                    msg.sender === 'user'
                      ? 'bg-blue-600 text-white'
                      : msg.isError
                        ? 'border border-rose-200 bg-rose-50 text-rose-800'
                        : 'border border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {/* Gợi ý câu hỏi nhanh khi mới mở khung chat */}
            {messages.length === 1 && !isLoading && (
              <div className="space-y-1.5 pt-1">
                <p className="text-xs font-medium text-slate-500">
                  Câu hỏi gợi ý:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_QUESTIONS.map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => void sendMessage(question)}
                      className="rounded-full border border-blue-200 bg-white px-3 py-1 text-left text-xs text-blue-700 transition-colors hover:bg-blue-50"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isLoading && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-500">
                  Đang trả lời...
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Liên kết chuyển tiếp sang biểu mẫu tư vấn (BR16, TC23) */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
            <span>Cần nhân viên liên hệ trực tiếp?</span>
            <Link
              href="/tu-van"
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-blue-600 hover:text-blue-700 hover:underline"
            >
              <span>Gửi yêu cầu tư vấn</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Ô nhập câu hỏi */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-200 bg-white p-3"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                maxLength={MAX_MESSAGE_LENGTH}
                placeholder="Nhập câu hỏi tuyển sinh..."
                aria-label="Nhập câu hỏi tuyển sinh"
                className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={isLoading || !input.trim()}
                aria-label="Gửi tin nhắn"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-right text-[11px] text-slate-400">
              {input.length}/{MAX_MESSAGE_LENGTH} ký tự
            </p>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Mở tư vấn AI Global Link"
          className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-3 text-sm font-medium text-white shadow-lg transition-transform hover:scale-105 hover:bg-blue-700"
        >
          <MessageCircle className="h-5 w-5" />
          <span>Tư vấn AI</span>
        </button>
      )}
    </div>
  );
}
