function splitBengaliTtsChunks(text: string, maxLen = 155): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const rawParts = cleaned
    .split(/(?<=[।!?.,;:])\s+|\s*[—–]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

  const result: string[] = [];
  for (const part of rawParts) {
    if (part.length <= maxLen) {
      result.push(part);
      continue;
    }
    const words = part.split(/\s+/);
    let current = '';
    for (const word of words) {
      if ((current + ' ' + word).trim().length <= maxLen) {
        current = (current + ' ' + word).trim();
      } else {
        if (current) result.push(current);
        current = word.length > maxLen ? word.slice(0, maxLen) : word;
      }
    }
    if (current) result.push(current);
  }
  return result.length > 0 ? result : [cleaned.slice(0, maxLen)];
}

function stripLeadingId3v2(bytes: Uint8Array): Uint8Array {
  if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const tagSize =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    const totalHeader = 10 + tagSize;
    if (totalHeader < bytes.length) {
      return bytes.subarray(totalHeader);
    }
  }
  return bytes;
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

async function fetchChunkWithRetry(chunk: string): Promise<Uint8Array> {
  const urls = [
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=bn&q=${encodeURIComponent(chunk)}`,
    `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=bn&q=${encodeURIComponent(chunk)}`,
  ];
  let lastErr: unknown = null;
  for (const ttsUrl of urls) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const upstream = await fetch(ttsUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
          },
        });
        if (!upstream.ok) {
          throw new Error(`TTS upstream HTTP ${upstream.status}`);
        }
        const arrBuf = await upstream.arrayBuffer();
        const bytes = new Uint8Array(arrBuf);
        if (bytes.byteLength > 0) return bytes;
        throw new Error('Empty upstream TTS chunk');
      } catch (err) {
        lastErr = err;
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 200));
        }
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('TTS chunk fetch failed');
}

export async function GET(request: Request): Promise<Response> {
  try {
    const reqUrl = new URL(request.url);
    const rawText = reqUrl.searchParams.get('text') || '';
    const cleaned = rawText.replace(/\s+/g, ' ').trim().slice(0, 1500);
    if (!cleaned) {
      return new Response(JSON.stringify({ success: false, message: 'text parameter required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const chunks = splitBengaliTtsChunks(cleaned, 155);
    const audioBuffers = await Promise.all(chunks.map((chunk) => fetchChunkWithRetry(chunk)));
    const cleanedAudioBuffers = audioBuffers.map((buf, idx) =>
      idx === 0 ? buf : stripLeadingId3v2(buf)
    );
    const mergedAudio = concatUint8Arrays(cleanedAudioBuffers);
    if (mergedAudio.byteLength === 0) {
      throw new Error('Empty TTS response');
    }

    const bodyBuffer = mergedAudio.buffer.slice(
      mergedAudio.byteOffset,
      mergedAudio.byteOffset + mergedAudio.byteLength
    ) as ArrayBuffer;

    return new Response(bodyBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(mergedAudio.byteLength),
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      },
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, message: err?.message || 'TTS generation failed' }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
}
