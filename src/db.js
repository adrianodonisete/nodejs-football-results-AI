import sqlite3 from "sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = dirname(__dirname);

/**
 * Caminho absoluto do SQLite. Use DATABASE_PATH (absoluto ou relativo ao cwd)
 * se a pasta do projeto for somente leitura (ex.: deploy).
 */
export function getDbPath() {
  const fromEnv = process.env.DATABASE_PATH?.trim();
  if (fromEnv) {
    return resolve(fromEnv);
  }
  return resolve(projectRoot, "db", "data", "database.db");
}

function ensureDbDirectory() {
  const dir = dirname(getDbPath());
  mkdirSync(dir, { recursive: true });
}

const CREATE_TABLE = `
CREATE TABLE IF NOT EXISTS results_2026_br_serie_a (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  home_goals_full_time INTEGER NOT NULL,
  away_goals_full_time INTEGER NOT NULL,
  home_goals_half_time INTEGER,
  away_goals_half_time INTEGER,
  match_date TEXT NOT NULL,
  round INTEGER NOT NULL,
  UNIQUE(round, home_team, away_team)
);
`;

const INSERT_OR_IGNORE = `
INSERT OR IGNORE INTO results_2026_br_serie_a (
  home_team,
  away_team,
  home_goals_full_time,
  away_goals_full_time,
  home_goals_half_time,
  away_goals_half_time,
  match_date,
  round
) VALUES (?, ?, ?, ?, ?, ?, ?, ?);
`;

export function openDatabase() {
  ensureDbDirectory();
  const dbPath = getDbPath();
  return new Promise((resolvePromise, reject) => {
    const db = new sqlite3.Database(
      dbPath,
      sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE,
      (err) => {
        if (err) {
          reject(err);
        } else {
          resolvePromise(db);
        }
      }
    );
  });
}

export function run(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) {
        reject(err);
      } else {
        resolve({ changes: this.changes });
      }
    });
  });
}

export function all(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}

export async function initSchema(db) {
  await run(db, CREATE_TABLE);
}

export async function insertMatchIfNew(db, row) {
  return run(db, INSERT_OR_IGNORE, [
    row.home_team,
    row.away_team,
    row.home_goals_full_time,
    row.away_goals_full_time,
    row.home_goals_half_time,
    row.away_goals_half_time,
    row.match_date,
    row.round
  ]);
}

export async function listResultsOrdered(db) {
  return all(
    db,
    `SELECT round, match_date, home_team, away_team,
            home_goals_full_time, away_goals_full_time,
            home_goals_half_time, away_goals_half_time
     FROM results_2026_br_serie_a
     ORDER BY round ASC, match_date ASC, home_team ASC`
  );
}
