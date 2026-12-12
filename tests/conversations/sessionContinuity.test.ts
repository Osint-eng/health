import http from 'http';
import type { AddressInfo } from 'net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app.ts';
import { resolveSessionContext } from '../../server/middleware/session.ts';

describe('Session Continuity & Single-Conversation History Grouping', () => {
  let server: http.Server;
  let baseUrl: string;
  const sessionTokensToCleanup: string[] = [];

  beforeAll(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    for (const token of sessionTokensToCleanup) {
      try {
        await fetch(`${baseUrl}/api/conversations`, {
          method: 'DELETE',
          headers: { 'X-Session-Token': token },
        });
      } catch {
        // Ignore cleanup errors
      }
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('emits X-Session-Token header on both new and existing verified sessions', () => {
    const firstHeaders: Record<string, string> = {};
    const firstRes = {
      setHeader(name: string, value: string) {
        firstHeaders[name.toLowerCase()] = value;
      },
    } as any;

    const created = resolveSessionContext({ headers: {}, secure: false } as any, firstRes, true)!;
    expect(created.sessionId).toMatch(/^sess_/);
    expect(firstHeaders['x-session-token']).toBe(created.sessionToken);

    const secondHeaders: Record<string, string> = {};
    const secondRes = {
      setHeader(name: string, value: string) {
        secondHeaders[name.toLowerCase()] = value;
      },
    } as any;

    const reused = resolveSessionContext(
      { headers: { cookie: `arogya_sid=${encodeURIComponent(created.sessionToken)}` }, secure: false } as any,
      secondRes,
      true
    )!;
    expect(reused.sessionId).toBe(created.sessionId);
    expect(secondHeaders['x-session-token']).toBe(created.sessionToken);
  });

  it('keeps multi-turn messages ("hello" -> "hey can you help me" -> question -> emergency) inside one conversation and upgrades title in-place', async () => {
    // 1. Create one conversation as a fresh guest without calling /api/me first
    const createRes = await fetch(`${baseUrl}/api/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'hello', topic: 'general', language: 'en' }),
    });
    expect(createRes.status).toBe(201);

    const sessionToken = createRes.headers.get('x-session-token');
    expect(sessionToken).toBeTruthy();
    sessionTokensToCleanup.push(sessionToken!);

    const createdConv = await createRes.json();
    const convId = createdConv.id;
    expect(convId).toMatch(/^conv_/);

    // 2. Send greeting ("hello")
    const turn1Res = await fetch(`${baseUrl}/api/conversations/${convId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Token': sessionToken!,
      },
      body: JSON.stringify({ text: 'hello', language: 'en' }),
    });
    expect(turn1Res.status).toBe(200);
    const turn1Msg = await turn1Res.json();
    expect(turn1Msg.status).toBe('conversational_help');

    // 3. Send follow-up product help ("hey can you help me") on the SAME conversation
    const turn2Res = await fetch(`${baseUrl}/api/conversations/${convId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Token': sessionToken!,
      },
      body: JSON.stringify({ text: 'hey can you help me', language: 'en' }),
    });
    expect(turn2Res.status).toBe(200);
    const turn2Msg = await turn2Res.json();
    expect(turn2Msg.status).toBe('conversational_help');

    // 4. Send a meaningful health question -> should upgrade title in-place without spawning a new conversation
    const meaningfulQuestion = 'What are the emergency warning signs of severe dengue?';
    const turn3Res = await fetch(`${baseUrl}/api/conversations/${convId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Token': sessionToken!,
      },
      body: JSON.stringify({ text: meaningfulQuestion, language: 'en' }),
    });
    expect(turn3Res.status).toBe(200);
    const turn3Msg = await turn3Res.json();
    expect(turn3Msg.conversation_id).toBe(convId);

    // 5. Send an acute emergency follow-up -> emergency routing must still trigger inside the same thread
    const turn4Res = await fetch(`${baseUrl}/api/conversations/${convId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Token': sessionToken!,
      },
      body: JSON.stringify({
        text: 'My father collapsed with severe chest pain and difficulty breathing',
        language: 'en',
      }),
    });
    expect(turn4Res.status).toBe(200);
    const turn4Msg = await turn4Res.json();
    expect(turn4Msg.status).toBe('urgent_help');
    expect(turn4Msg.is_urgent).toBe(true);
    expect(turn4Msg.text).toContain('108');

    // 6. Verify GET /api/conversations returns exactly ONE conversation with all 8 messages and upgraded title
    const listRes = await fetch(`${baseUrl}/api/conversations`, {
      headers: { 'X-Session-Token': sessionToken! },
    });
    expect(listRes.status).toBe(200);
    const list = await listRes.json();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(convId);
    expect(list[0].title).toBe(meaningfulQuestion);
    expect(list[0].messages).toHaveLength(8);
    expect(list[0].messages.filter((m: any) => m.role === 'user').map((m: any) => m.text)).toEqual([
      'hello',
      'hey can you help me',
      meaningfulQuestion,
      'My father collapsed with severe chest pain and difficulty breathing',
    ]);
  });
});
