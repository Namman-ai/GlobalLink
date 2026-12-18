import { NextRequest } from 'next/server';
import { handleChatPost } from '@/app/api/chat/_chatbot/handler';

export async function POST(request: NextRequest) {
  return handleChatPost(request);
}
