import express from 'express';
import {
	getFixtureIfExists,
	getLastMatchesForTeam,
	getPoissonCache,
	initSchema,
	listDistinctTeamNames,
	listResultsOrdered,
	openDatabase,
	upsertPoissonCache,
} from './db.js';
import { page, esc } from './layout.js';
import {
	buildPoissonViewModel,
	renderPoissonError,
	renderPoissonPage,
	resolveCanonicalTeam,
	summarizeTeamForm,
} from './poisson-handler.js';
import { syncResultsFromSource } from './sync.js';

const PORT = Number(process.env.PORT) || 3008;

async function fetchResultsRows() {
	const db = await openDatabase();
	try {
		await initSchema(db);
		return listResultsOrdered(db);
	} finally {
		await new Promise((resolve, reject) => {
			db.close(err => {
				if (err) {
					reject(err);
				} else {
					resolve();
				}
			});
		});
	}
}

function formatHalfTime(row) {
	const h = row.home_goals_half_time;
	const a = row.away_goals_half_time;
	if (h == null || a == null) {
		return '—';
	}
	return `${h} x ${a}`;
}

function roundRowClass(round) {
	const n = Number(round);
	const parity = Number.isFinite(n) && n % 2 === 1 ? 'odd' : 'even';
	return `round-row round-row--${parity}`;
}

const app = express();

app.get('/', (_req, res) => {
	const body = `
    <div class="card">
      <h2 style="margin-top:0;">Ligas disponíveis</h2>
      <ul class="leagues">
        <li>
          <a href="/br-league-2026/results">Campeonato Brasileiro 2026</a>
          <span style="color:#666;"> — resultados sincronizados do arquivo openfootball (<code>2026_br1.txt</code>).</span>
        </li>
        <li>
          <a href="/br-league-2026/poisson">Modelo Poisson (probabilidades)</a>
          <span style="color:#666;"> — use <code>?teamHome=…&amp;teamAway=…</code> com nomes exatos da base.</span>
        </li>
      </ul>
    </div>
  `;
	res.type('html').send(page('Futebol Brasil', body));
});

app.get('/br-league-2026/results', async (_req, res) => {
	try {
		const rows = await fetchResultsRows();
		const tableRows = rows
			.map(
				row => `
      <tr class="${roundRowClass(row.round)}">
        <td>${esc(row.round)}</td>
        <td>${esc(row.match_date)}</td>
        <td><strong>${esc(row.home_team)}</strong></td>
        <td class="resultado">${esc(row.home_goals_full_time)} x ${esc(row.away_goals_full_time)}</td>
        <td><strong>${esc(row.away_team)}</strong></td>
        <td><div class="ht">${esc(formatHalfTime(row))}</div></td>
      </tr>`,
			)
			.join('');

		const body = `
      <h2 style="margin-top:0;">Resultados da Serie A 2026</h2>
      <div class="card" style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th>Rodada</th>
              <th>Data/Hora</th>
              <th>Mandante</th>
              <th class="resultado">Resultado</th>
              <th>Visitante</th>
              <th>Primeiro Tempo</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows || `<tr><td colspan="6">Nenhum resultado gravado ainda. Reinicie o servidor após verificar a conexão com a fonte.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
		res.type('html').send(page('Resultados da Serie A 2026', body));
	} catch (err) {
		res
			.status(500)
			.type('html')
			.send(
				page('Erro', `<div class="card"><p>Não foi possível carregar os resultados: ${esc(err.message)}</p></div>`),
			);
	}
});

function closeDb(db) {
	return new Promise((resolve, reject) => {
		db.close(err => {
			if (err) {
				reject(err);
			} else {
				resolve();
			}
		});
	});
}

const POISSON_ROUTES = ['/br-league-2026/poisson', '/br-league-2026/poisson/'];

for (const path of POISSON_ROUTES) {
	app.get(path, async (req, res) => {
		const qHome = req.query.teamHome;
		const qAway = req.query.teamAway;
		const teamHome = typeof qHome === 'string' ? qHome : '';
		const teamAway = typeof qAway === 'string' ? qAway : '';

		if (!teamHome.trim() || !teamAway.trim()) {
			res
				.type('html')
				.status(400)
				.send(
					page(
						'Poisson',
						renderPoissonError(
							'Parâmetros obrigatórios: teamHome e teamAway. Ex.: /br-league-2026/poisson?teamHome=Botafogo%20FR&teamAway=Mirassol%20FC',
						),
					),
				);
			return;
		}

		const db = await openDatabase();
		try {
			await initSchema(db);
			const distinct = await listDistinctTeamNames(db);
			const homeCanon = resolveCanonicalTeam(teamHome, distinct);
			const awayCanon = resolveCanonicalTeam(teamAway, distinct);

			if (!homeCanon) {
				res
					.type('html')
					.status(404)
					.send(
						page(
							'Poisson',
							renderPoissonError(
								`Time mandante não encontrado na base: ${teamHome.trim()}. Use o nome exatamente como nos resultados.`,
							),
						),
					);
				return;
			}
			if (!awayCanon) {
				res
					.type('html')
					.status(404)
					.send(
						page(
							'Poisson',
							renderPoissonError(
								`Time visitante não encontrado na base: ${teamAway.trim()}. Use o nome exatamente como nos resultados.`,
							),
						),
					);
				return;
			}
			if (homeCanon === awayCanon) {
				res
					.type('html')
					.status(400)
					.send(
						page(
							'Poisson',
							renderPoissonError('teamHome e teamAway devem ser times diferentes.'),
						),
					);
				return;
			}

			const cached = await getPoissonCache(db, homeCanon, awayCanon);
			if (cached?.content) {
				try {
					const vm = JSON.parse(cached.content);
					if (
						vm &&
						vm.version === 1 &&
						vm.homeTeam === homeCanon &&
						vm.awayTeam === awayCanon
					) {
						res
							.type('html')
							.send(page('Poisson', renderPoissonPage(vm, { fromCache: true })));
						return;
					}
				} catch {
					// recalcula
				}
			}

			const homeLast = await getLastMatchesForTeam(db, homeCanon, 10);
			const awayLast = await getLastMatchesForTeam(db, awayCanon, 10);
			if (homeLast.length === 0) {
				res
					.type('html')
					.status(400)
					.send(
						page(
							'Poisson',
							renderPoissonError(
								`Sem jogos na base para calcular a amostra do mandante (${homeCanon}).`,
							),
						),
					);
				return;
			}
			if (awayLast.length === 0) {
				res
					.type('html')
					.status(400)
					.send(
						page(
							'Poisson',
							renderPoissonError(
								`Sem jogos na base para calcular a amostra do visitante (${awayCanon}).`,
							),
						),
					);
				return;
			}

			const fixture = await getFixtureIfExists(db, homeCanon, awayCanon);
			const homeForm = summarizeTeamForm(homeLast, homeCanon);
			const awayForm = summarizeTeamForm(awayLast, awayCanon);
			const vm = buildPoissonViewModel(
				homeCanon,
				awayCanon,
				fixture,
				homeForm,
				awayForm,
			);
			await upsertPoissonCache(db, homeCanon, awayCanon, JSON.stringify(vm));
			res.type('html').send(page('Poisson', renderPoissonPage(vm)));
		} catch (err) {
			res
				.status(500)
				.type('html')
				.send(
					page('Poisson', renderPoissonError(`Erro: ${err.message}`)),
				);
		} finally {
			await closeDb(db);
		}
	});
}

async function start() {
	try {
		await syncResultsFromSource();
		console.log('Sincronização com a fonte openfootball concluída.');
	} catch (err) {
		console.error('Falha na sincronização inicial:', err.message);
	}

	app.listen(PORT, () => {
		console.log(`Servidor em http://localhost:${PORT}`);
	});
}

start();
