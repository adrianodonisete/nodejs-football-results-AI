import { readFile } from "node:fs/promises";

export const SOURCE_URL =
  "https://raw.githubusercontent.com/openfootball/south-america/master/brazil/2026_br1.txt";

const LOCAL_FALLBACK_PATH = new URL("../results/2026_br1.txt", import.meta.url);

async function readFromUrl(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Falha ao baixar arquivo: ${response.status} ${response.statusText}`);
  }
  return response.text();
}

async function readFromFallback() {
  return readFile(LOCAL_FALLBACK_PATH, "utf8");
}

export async function loadSourceText() {
  try {
    return await readFromUrl(SOURCE_URL);
  } catch {
    console.warn("Nao foi possivel baixar o arquivo remoto. Tentando fallback local...");
    return readFromFallback();
  }
}
