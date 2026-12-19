import { handleChatCleanupRequest } from '@/app/api/cron/chat-cleanup/_handler';

export async function GET(request: Request) {
  return handleChatCleanupRequest(request);
}

export async function POST(request: Request) {
  return handleChatCleanupRequest(request);
}
