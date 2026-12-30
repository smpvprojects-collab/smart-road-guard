import dotenv from 'dotenv';
dotenv.config();

import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const SAMPLE_IMAGES_DIR = path.resolve(__dirname, 'src/assets/images');

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const DetectHazardSchema = z.object({
  imageBase64: z.string().max(10_000_000).optional(),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  sampleImagePath: z.string().max(300).optional(),
  areaHint: z.string().max(100).optional(),
});

const UploadImageSchema = z.object({
  imageBase64: z.string().min(20).max(8_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
});

const app = express();
app.use(express.json({ limit: '12mb' }));

// Serve locally saved hazard photos cleanly so Firestore only stores short URL strings
app.use('/api/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

app.post('/api/uploads', (req: Request, res: Response) => {
  const parsed = UploadImageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid image upload payload.' });
    return;
  }

  try {
    const ext =
      parsed.data.mimeType === 'image/png'
        ? 'png'
        : parsed.data.mimeType === 'image/webp'
          ? 'webp'
          : 'jpg';
    const fileId = `hz_${crypto.randomBytes(12).toString('hex')}.${ext}`;
    const cleanBase64 = parsed.data.imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.length === 0 || buffer.length > 5_000_000) {
      res.status(400).json({ error: 'Image file size must be between 1 byte and 5 MB.' });
      return;
    }

    const filePath = path.join(UPLOADS_DIR, fileId);
    fs.writeFileSync(filePath, buffer);
    res.json({ url: `/api/uploads/${fileId}` });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Failed to store uploaded photo.' });
  }
});

app.post('/api/ai/detect-hazard', async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: 'Gemini API key is not configured. Please check Settings > Secrets.',
    });
    return;
  }

  const parsed = DetectHazardSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid detection request payload.' });
    return;
  }

  let base64Data = '';
  let mimeType: 'image/jpeg' | 'image/png' | 'image/webp' = 'image/jpeg';

  try {
    if (parsed.data.sampleImagePath) {
      // Strictly validate basename inside src/assets/images to prevent path traversal
      const normalizedPrefix = '/src/assets/images/';
      if (!parsed.data.sampleImagePath.startsWith(normalizedPrefix)) {
        res.status(400).json({ error: 'Invalid sample image path.' });
        return;
      }
      const filename = path.basename(parsed.data.sampleImagePath);
      if (!/^[a-zA-Z0-9_\-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
        res.status(400).json({ error: 'Invalid sample image filename.' });
        return;
      }
      const resolvedPath = path.join(SAMPLE_IMAGES_DIR, filename);
      if (!fs.existsSync(resolvedPath)) {
        res.status(404).json({ error: 'Sample road image not found.' });
        return;
      }
      base64Data = fs.readFileSync(resolvedPath).toString('base64');
      mimeType = filename.endsWith('.png')
        ? 'image/png'
        : filename.endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';
    } else if (parsed.data.imageBase64) {
      base64Data = parsed.data.imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
      mimeType = parsed.data.mimeType || 'image/jpeg';
    } else {
      res.status(400).json({ error: 'Please provide a road image to analyze.' });
      return;
    }

    const areaContext = parsed.data.areaHint
      ? `Location context: ${parsed.data.areaHint}, Rajamahendravaram, Andhra Pradesh, India.`
      : 'Location context: urban road in Rajamahendravaram, Andhra Pradesh, India.';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a road safety computer vision inspector specializing in Indian urban and highway roads. Inspect the provided street-level image carefully to identify potholes, water-filled potholes, unmarked or worn speed breakers, and surface road damage (alligator cracking, crumbling edges, loose gravel). Produce concise, factual JSON with practical voice alerts in both English and Telugu for motorcycle and car riders.',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: base64Data,
        },
        {
          type: 'text',
          text: `${areaContext} Analyze this road photo and classify the primary road hazard. If water hides the cavity depth, classify as water_pothole and set isWaterFilled to true. Rate confidence honestly (0-100). Provide short, clear rider voice alerts for English and Telugu.`,
        },
      ],
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            detectedHazard: { type: 'boolean' },
            type: {
              type: 'string',
              enum: ['pothole', 'water_pothole', 'speed_breaker', 'road_damage'],
            },
            severity: {
              type: 'string',
              enum: ['low', 'medium', 'high', 'critical'],
            },
            confidence: { type: 'number' },
            isWaterFilled: { type: 'boolean' },
            title: { type: 'string' },
            summary: { type: 'string' },
            voiceAlertEn: { type: 'string' },
            voiceAlertTe: { type: 'string' },
            recommendedAction: { type: 'string' },
          },
          required: [
            'detectedHazard',
            'type',
            'severity',
            'confidence',
            'isWaterFilled',
            'title',
            'summary',
            'voiceAlertEn',
            'voiceAlertTe',
            'recommendedAction',
          ],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty response from AI hazard detector.' });
      return;
    }

    const result = JSON.parse(rawText);
    res.json({
      detectedHazard: Boolean(result.detectedHazard),
      type: ['pothole', 'water_pothole', 'speed_breaker', 'road_damage'].includes(result.type)
        ? result.type
        : 'pothole',
      severity: ['low', 'medium', 'high', 'critical'].includes(result.severity)
        ? result.severity
        : 'medium',
      confidence: Math.max(0, Math.min(100, Math.round(Number(result.confidence) || 0))),
      isWaterFilled: Boolean(result.isWaterFilled),
      title: String(result.title || 'Detected Road Hazard').slice(0, 120),
      summary: String(result.summary || '').slice(0, 300),
      voiceAlertEn: String(result.voiceAlertEn || '').slice(0, 200),
      voiceAlertTe: String(result.voiceAlertTe || '').slice(0, 200),
      recommendedAction: String(result.recommendedAction || '').slice(0, 200),
    });
  } catch (err: unknown) {
    console.error('AI hazard detection error:', err);
    const message =
      err instanceof Error ? err.message : 'Unable to analyze road image right now.';
    const status = message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
      ? 429
      : message.includes('403') || message.includes('API_KEY_INVALID')
        ? 403
        : 500;
    res.status(status).json({ error: message });
  }
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RoadGuard server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RoadGuard server:', err);
  process.exit(1);
});
