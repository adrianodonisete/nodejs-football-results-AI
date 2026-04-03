import { loadSourceText } from "./source.js";
import { formatSections, parseMatchdaySections } from "./parser.js";

async function main() {
  try {
    const content = await loadSourceText();
    const sections = parseMatchdaySections(content);
    const firstTwo = sections.slice(0, 2);

    if (firstTwo.length < 2) {
      throw new Error("Nao foi possivel identificar duas rodadas no arquivo.");
    }

    const output = formatSections(firstTwo);
    console.log(output);
  } catch (error) {
    console.error("Erro ao processar resultados:", error.message);
    process.exitCode = 1;
  }
}

main();
