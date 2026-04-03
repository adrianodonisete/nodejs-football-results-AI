import express from 'express';
import { initSchema, listResultsOrdered, openDatabase } from './db.js';
import { page, esc } from './layout.js';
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
      <tr>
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
