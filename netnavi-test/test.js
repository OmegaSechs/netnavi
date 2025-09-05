import dotenv from "dotenv";
import { v4 as uuidv4 } from "uuid";
import fs from "fs";
import path from "path";
import { pcm16leToWav } from "./utils/wav.js";
import { GoogleGenAI } from "@google/genai";
import readlineSync from "readline-sync";

dotenv.config();

const API_KEY = process.env.GEMINI_API_KEY;
const TEXT_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const TTS_MODEL = process.env.TTS_MODEL || "gemini-2.5-flash-preview-tts";

if (!API_KEY) {
  console.error("❌ Coloque sua GEMINI_API_KEY no .env");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

async function main() {
  console.log("🤖 NetNavi inicializado!");
  while (true) {
    const userInput = readlineSync.question("Você: ");
    if (userInput.toLowerCase() === "sair") {
      console.log("Encerrando...");
      break;
    }

    try {
      // 1) Texto → resposta
      const textResp = await ai.models.generateContent({
        model: TEXT_MODEL,
        contents: userInput
      });

      const reply = textResp.text || textResp?.candidates?.[0]?.content?.parts?.[0]?.text || "Não consegui gerar resposta.";
      console.log("NetNavi:", reply);

      // 2) Gera TTS (áudio)
      const ttsResp = await ai.models.generateContent({
        model: TTS_MODEL,
        contents: reply,
        config: { responseModalities: ["AUDIO"] }
      });

      const base64Audio = ttsResp?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) return console.warn("⚠️ TTS não retornou áudio.");

      const pcmBuffer = Buffer.from(base64Audio, "base64");
      const wavBuffer = pcm16leToWav(pcmBuffer, 24000);

      const outDir = path.join(process.cwd(), "respostas");
      if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);
      const filePath = path.join(outDir, `${uuidv4()}.wav`);
      fs.writeFileSync(filePath, wavBuffer);

      console.log(`🔊 Áudio salvo em: ${filePath}`);
    } catch (err) {
      console.error("❌ Erro:", err.message);
    }
  }
}

main();
