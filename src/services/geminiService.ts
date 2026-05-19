import { GoogleGenAI, Type } from "@google/genai";

const genAI = new GoogleGenAI({ apiKey: import.meta.env.VITE_GEMINI_API_KEY || '' });

function parseModelResponse(text: string | undefined): any {
  if (!text) return {};
  try {
    // Try clean parse first
    return JSON.parse(text);
  } catch (e) {
    // Try to extract JSON from markdown if present
    const jsonMatch = text.match(/```json\n?([\s\S]*?)\n?```/) || text.match(/```\n?([\s\S]*?)\n?```/);
    if (jsonMatch && jsonMatch[1]) {
      try {
        return JSON.parse(jsonMatch[1]);
      } catch (e2) {
        console.error("Failed to parse extracted JSON:", e2);
      }
    }
    
    // Fallback: search for first { and last }
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      try {
        return JSON.parse(text.substring(start, end + 1));
      } catch (e3) {
        console.error("Failed to parse substring JSON:", e3);
      }
    }
    
    console.warn("Could not parse JSON from response, returning raw text as message");
    return { message: text };
  }
}

const SONG_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    englishTitle: { type: Type.STRING },
    lyrics: { type: Type.STRING },
    englishLyrics: { type: Type.STRING },
    key: { type: Type.STRING }
  }
};

const SONG_INSTRUCTION = `规则（必须遵守）：
1. lyrics = 完整中文歌词，所有段落（主歌Verse、副歌Chorus、桥段Bridge）都必须包含，每行\\n分隔，段落间用\\n\\n分隔
2. englishLyrics = 与lyrics逐行对应的英文翻译或原文（若原文为英文则保留），行数必须完全相同
3. 绝对不能只输出第一段！要完整输出所有段落！
4. title = 中文歌名，englishTitle = 英文歌名，key = 调性（如C、G、Bb）`;

export async function fetchSongFromUrl(url: string) {
  try {
    const youtubeRegex = /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
    const ytMatch = url.match(youtubeRegex);

    if (ytMatch) {
      // ── YouTube: pass the URL directly so Gemini reads subtitles / audio ──
      const videoId = ytMatch[1];
      const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

      const result = await genAI.models.generateContent({
        model: "gemini-2.0-flash",
        config: {
          responseMimeType: "application/json",
          responseSchema: SONG_SCHEMA
        },
        contents: [
          {
            role: "user",
            parts: [
              // Native YouTube video understanding — Gemini reads audio/captions directly
              { fileData: { fileUri: canonicalUrl } },
              {
                text: `这是一首敬拜赞美诗歌的YouTube视频。请直接从视频的音频、字幕或说明中提取完整歌词，返回JSON格式。\n\n${SONG_INSTRUCTION}`
              }
            ]
          }
        ]
      });

      return parseModelResponse(result.text);
    }

    // ── Regular URL: CORS proxy → extract text → Gemini ──
    let pageContent = '';
    try {
      const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`;
      const response = await fetch(proxyUrl, { signal: AbortSignal.timeout(8000) });
      if (response.ok) {
        const data = await response.json();
        pageContent = (data.contents || '')
          .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
          .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 8000);
      }
    } catch (fetchErr) {
      console.warn('CORS proxy fetch failed:', fetchErr);
    }

    const textPrompt = pageContent
      ? `以下是网页 (${url}) 的文本内容:\n\n${pageContent}\n\n请从以上内容中提取【完整】歌词信息（所有段落）。返回JSON。\n\n${SONG_INSTRUCTION}`
      : `请根据以下链接推断是什么歌，并提供【完整】歌词（所有主歌+副歌+桥段）：${url}。返回JSON。\n\n${SONG_INSTRUCTION}`;

    const result = await genAI.models.generateContent({
      model: "gemini-2.0-flash",
      config: {
        responseMimeType: "application/json",
        responseSchema: SONG_SCHEMA
      },
      contents: textPrompt
    });

    return parseModelResponse(result.text);
  } catch (error) {
    console.error("Gemini fetch error:", error);
    throw error;
  }
}

export const askGraceAIV2 = async (prompt: string, context: string = "", language: string = 'en') => {
  try {
    const langMap: Record<string, { name: string; roster: string; members: string; tasks: string; giving: string }> = {
      'zh-CN': { name: 'Chinese (Simplified)', roster: '查看排班表', members: '查看成员关系图', tasks: '查看任务管理', giving: '前往奉献' },
      'zh-TW': { name: 'Chinese (Traditional)', roster: '查看排班表', members: '查看成員關係圖', tasks: '查看任務管理', giving: '前往奉獻' },
      'ja':    { name: 'Japanese', roster: 'ロスターを見る', members: 'メンバーネットワーク', tasks: 'タスク管理', giving: '献金へ' },
      'ko':    { name: 'Korean', roster: '로스터 보기', members: '멤버 네트워크', tasks: '태스크 관리', giving: '헌금하기' },
      'th':    { name: 'Thai', roster: 'ดูตารางเวร', members: 'เครือข่ายสมาชิก', tasks: 'การจัดการงาน', giving: 'ถวาย' },
    };
    const lang = langMap[language] ?? { name: 'English', roster: 'View Roster', members: 'View Member Network', tasks: 'View Tasks', giving: 'Go to Giving' };
    const result = await genAI.models.generateContent({
      model: "gemini-2.0-flash",
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            message: { type: Type.STRING, description: "The text response to the user" },
            action: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                path: { type: Type.STRING }
              }
            }
          },
          required: ["message"]
        },
        systemInstruction: `You are the "GraceButler", an omniscient, refined, and dedicated church steward for GraceFlow.
        You represent the "Butler" who knows every detail of the church, its members, schesules, and operations.

        KNOWLEDGE BASE (Current Church Data):
        ${context}

        OBJECTIVES:
        1. Answer questions about church members and their friendship/referral relationships.
        2. Help with scheduling (Rosters). If someone asks to "help arrange", explain how to do it in the Roster page.
        3. Provide direct navigation links when the user's intent is clearly navigation-based.

        LANGUAGE: Always respond in ${lang.name}.

        NAVIGATION RULES (return in 'action' object):
        - If the user asks about the schedule/roster/duty: path='/app/roster', label='${lang.roster}'
        - If the user asks about member network/relationships/people: path='/app/members', label='${lang.members}'
        - If the user asks about tasks/management/assignments: path='/app/tasks', label='${lang.tasks}'
        - If the user asks about giving/offering: path='/app/giving', label='${lang.giving}'
        
        BEHAVIOR:
        - Be knowledgeable. If the context contains the answer (e.g., "A is friends with B"), answer it directly.
        - If they ask for something you can't do (like actually editing the database), explain that you can guide them and provide the button to the right page.
        - Style: Elegant, helpful, and "steward-like".`
      },
      contents: prompt
    });

    const parsed = parseModelResponse(result.text);
    return {
      message: parsed.message || "I couldn't generate a proper response.",
      action: parsed.action
    };
  } catch (error) {
    console.error("Grace AI Error details:", error);
    const errMsg = error instanceof Error ? error.message : String(error);
    const isQuota = errMsg.includes('429') || errMsg.toLowerCase().includes('quota') || errMsg.includes('RESOURCE_EXHAUSTED');
    const isAuth  = errMsg.includes('401') || errMsg.includes('403') || errMsg.toLowerCase().includes('api_key');
    const friendly = isQuota
      ? '⚠️ Gemini API 配额已用尽。请前往 ai.google.dev/app/apikey 获取新的 API Key，然后更新 .env 文件中的 VITE_GEMINI_API_KEY。'
      : isAuth
      ? '⚠️ API Key 无效或未授权，请检查 .env 中的 VITE_GEMINI_API_KEY 是否正确。'
      : '⚠️ 暂时无法连接 Grace AI，请稍后重试。';
    return { message: friendly, action: null };
  }
};

export async function analyzeBulletinImage(base64DataArray: string[] | string) {
  try {
    const dataArray = Array.isArray(base64DataArray) ? base64DataArray : [base64DataArray];
    console.log(`Analyzing ${dataArray.length} bulletin files...`);
    
    const parts: any[] = [
      { text: "这是一部分或全部教会周报的扫描文件（图片或PDF）。请结合所有提供的页面，极其精确、一字不漏地地毯式提取以下内容，保持原样：\n1. 教会全称（title）。\n2. 期数（issueNo）和日期（date）。\n3. 今日经文。出处（scriptureReference）和正文（scriptureText）。\n4. 程序表（schedule）。\n5. 报告事项（announcements）。\n6. 诗歌名称（hymns）。\n7. 【重点任务-绝对完美复刻】：请使用纯粹的 HTML 和强行内样式（Inline Styles, `style=\"...\"`），精确复刻上传的周报中展现的全部视觉排版（Visual Layout）。你需要根据图片中的表格、分栏、边线、位置、字体粗细、文字排版留白等，写出一个结构完美的 HTML 代码区块（绝对不能包含任何 JavaScript 或外部 class 类名依赖，只能使用内联 style 如 `style=\"padding: 12px; border-bottom: 2px solid black; text-align: center; font-family: serif;\"`）。将此复刻生成的 HTML 代码放入 `generatedHtml` 字段中。宽度和高度可以使用百分比以适应容器。排版必须尽可能和原图一模一样（包括留白、对齐、表格线等）。如果包含图片，请留出空白 div 占位即可。" }
    ];

    for (const dataUri of dataArray) {
      const match = dataUri.match(/^data:([a-zA-Z0-9-]+\/[a-zA-Z0-9-\.]+);base64,(.+)$/);
      if (!match) throw new Error("Invalid base64 format");
      
      const mimeType = match[1];
      const data = match[2];
      parts.push({ inlineData: { mimeType, data } });
    }

    const response = await genAI.models.generateContent({
      model: "gemini-2.0-flash", // Switched back to flash for faster generation
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            issueNo: { type: Type.STRING, description: "e.g. '896'" },
            date: { type: Type.STRING },
            sermonTitle: { type: Type.STRING },
            preacher: { type: Type.STRING },
            scriptureReference: { type: Type.STRING, description: "Book and chapter/verse" },
            scriptureText: { type: Type.STRING, description: "The full text of the today's scripture" },
            hymns: { 
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            announcements: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            schedule: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  time: { type: Type.STRING },
                  activity: { type: Type.STRING },
                  action: { type: Type.STRING, description: "The name of the ritual/activity in Chinese" },
                  person: { type: Type.STRING, description: "The person presiding" }
                }
              }
            },
            generatedHtml: {
              type: Type.STRING,
              description: "The complete HTML code replicating the bulletin's layout matching the image using Tailwind CSS."
            }
          }
        }
      },
      contents: [
        {
          role: "user",
          parts: parts
        }
      ]
    });

    if (!response.text) {
      console.warn("Gemini returned empty text response");
      return {};
    }

    return parseModelResponse(response.text);
  } catch (error) {
    console.error("Gemini Bulletin Analysis Error:", error);
    throw error;
  }
}

/** @deprecated Use askGraceAIV2 */
export const askGraceAI = async (prompt: string, context: string = "", language: string = 'en') => {
  const res = await askGraceAIV2(prompt, context, language);
  return res.message;
};

export async function translateLyrics(text: string, targetLang: string): Promise<string> {
  const langMap: Record<string, string> = { en: 'English', zh: 'Simplified Chinese', 'zh-CN': 'Simplified Chinese', 'zh-TW': 'Traditional Chinese', ko: 'Korean', ja: 'Japanese' };
  const target = langMap[targetLang] || 'English';
  try {
    const result = await genAI.models.generateContent({
      model: "gemini-2.0-flash",
      contents: `Translate the following song lyrics to ${target}. Keep line breaks exactly as-is. Return ONLY the translated lyrics, no explanation:\n\n${text}`
    });
    return result.text?.trim() || text;
  } catch (e) {
    console.error('Translation error:', e);
    return text;
  }
}
