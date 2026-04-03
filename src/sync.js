import { initSchema, insertMatchIfNew, openDatabase } from "./db.js";
import { flattenFinishedMatches, parseMatchdaySections } from "./parser.js";
import { loadSourceText } from "./source.js";

export async function syncResultsFromSource() {
  const content = await loadSourceText();
  const sections = parseMatchdaySections(content);
  const rows = flattenFinishedMatches(sections);

  const db = await openDatabase();
  try {
    await initSchema(db);
    for (const row of rows) {
      await insertMatchIfNew(db, row);
    }
    return { insertedCandidates: rows.length };
  } finally {
    await new Promise((resolve, reject) => {
      db.close((err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });
  }
}
