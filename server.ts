import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/voice/transcribe', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'GEMINI_API_KEY tidak tersedia di server. Silakan cek panel Settings > Secrets.',
        });
        return;
      }

      const body = req.body as {
        audioBase64?: unknown;
        mimeType?: unknown;
        lang?: unknown;
      };

      if (typeof body.audioBase64 !== 'string' || body.audioBase64.length < 32) {
        res.status(400).json({ error: 'Data audio tidak valid atau terlalu pendek.' });
        return;
      }

      const rawMime = typeof body.mimeType === 'string' ? body.mimeType : 'audio/webm';
      const cleanMime = rawMime.split(';')[0].trim() || 'audio/webm';
      const langHint = body.lang === 'en' ? 'English or Indonesian' : 'Indonesian (Bahasa Indonesia)';

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime,
                data: body.audioBase64,
              },
            },
            {
              text:
                `Transcribe the spoken voice command verbatim in ${langHint}. ` +
                'Context: airport electronics (ELBAN) 3D simulator voice commands such as ' +
                '"Nyalakan lampu", "Matikan lampu", "Naik ke lantai 2", "Turun ke lantai 1", ' +
                '"Ajak saya keliling", "Berhenti keliling", "Buka proyektor hologram", ' +
                '"Tampilkan PAS pada proyektor hologram", "Tampilkan X-Ray", "WTMD", "PABX", ' +
                '"IGCS", "FIDS", "CCTV", "NVR", "Switch", "Server", "UPS", "MCFA", "Videotron". ' +
                'Output ONLY the exact transcribed text with no quotes or extra commentary. ' +
                'If only silence or background noise is audible, output an empty string.',
            },
          ],
        },
      });

      const transcript = (response.text ?? '')
        .trim()
        .replace(/^["'`]+|["'`]+$/g, '')
        .trim();

      res.json({ transcript });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mentranskripsi audio mikrofon.';
      console.error('[/api/voice/transcribe]', msg);
      res.status(502).json({ error: msg });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
