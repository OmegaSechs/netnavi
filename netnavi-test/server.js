import express from 'express';
import dotenv from 'dotenv';
import bodyParser from 'body-parser';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { pcm16leToWav } from './utils/wav.js';
import GenAI from '@google/genai';

dotenv.config();

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.GEMINI_API_KEY;
const TTS_MODEL = process.env.TTS_MODEL || 'gemini-2.5-flash-preview-tts';
const TEXT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

if (!API_KEY) {
  console.error('Falta GEMINI_API_KEY no .env');
  process.exit(1);
}

const app = express();
app.use(bodyParser.json({ limit: '1mb' }));
app.use(bodyParser.urlencoded({ extended: true }));

const client = new GenAI({ apiKey: API_KEY });

app.get('/health', (req, res) => res.json({ ok: true }));

app.post('/chat', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || typeof text !== 'string') return res.status(400).json({ error: 'texto requerido' });

    const systemInstruction = `Você é um NetNavi amigável, curto e prestativo. Use até 2 frases. ` +
      `Se o usuário pedir instruções técnicas, detalhe passos numerados.`;

    const genTextResp = await client.models.generateContent({
      model: TEXT_MODEL,
      contents: [
        { role: 'system', parts: [{ text: systemInstruction }] },
        { role: 'user', parts: [{ text }] }
      ]
    });

    const reply = genTextResp?.text ||
      genTextResp?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'Desculpe, não consegui gerar resposta.';

    const ttsResp = await client.models.generateContent({
      model: TTS_MODEL,
      contents: [{ role: 'user', parts: [{ text: reply }] }],
      config: { responseModalities: ['AUDIO'] }
    });

    let base64Audio = null;
    try {
      base64Audio =
        ttsResp?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ||
        ttsResp?.candidates?.[0]?.content?.parts?.[0]?.text;
    } catch (e) {}

    if (!base64Audio) {
      return res.json({ reply, audioBase64: null });
    }

    const pcmBuffer = Buffer.from(base64Audio, 'base64');
    const wavBuffer = pcm16leToWav(pcmBuffer, 24000);

    const id = uuidv4();
    const outPath = path.join(process.cwd(), 'tmp');
    if (!fs.existsSync(outPath)) fs.mkdirSync(outPath);
    const wavPath = path.join(outPath, `${id}.wav`);
    fs.writeFileSync(wavPath, wavBuffer);

    const wavBase64 = wavBuffer.toString('base64');
    res.json({ reply, audioBase64: wavBase64 });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'erro interno', detail: String(err) });
  }
});

app.listen(PORT, () => console.log(`Servidor rodando em http://localhost:${PORT}`));
