import {
	asianHandicapTable,
	asianTotalsTable,
	estimateLambdasFromForm,
	moneyLineProbs,
	overUnder25Probs,
} from './poisson-math.js';
import { esc } from './layout.js';

export function resolveCanonicalTeam(param, distinctNames) {
	const raw = String(param ?? '').trim();
	if (!raw) {
		return null;
	}
	const exact = distinctNames.find((n) => n === raw);
	if (exact) {
		return exact;
	}
	const lower = raw.toLowerCase();
	return distinctNames.find((n) => n.toLowerCase() === lower) ?? null;
}

function mean(nums) {
	if (!nums.length) {
		return 0;
	}
	return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function summarizeTeamForm(matches, canonicalName) {
	let w = 0;
	let d = 0;
	let l = 0;
	const scored = [];
	const conceded = [];
	for (const m of matches) {
		let gf;
		let ga;
		if (m.home_team === canonicalName) {
			gf = m.home_goals_full_time;
			ga = m.away_goals_full_time;
		} else {
			gf = m.away_goals_full_time;
			ga = m.home_goals_full_time;
		}
		scored.push(gf);
		conceded.push(ga);
		if (gf > ga) {
			w++;
		} else if (gf === ga) {
			d++;
		} else {
			l++;
		}
	}
	return {
		n: matches.length,
		w,
		d,
		l,
		avgScored: mean(scored),
		avgConceded: mean(conceded),
	};
}

export function buildPoissonViewModel(
	homeCanonical,
	awayCanonical,
	fixtureRow,
	homeForm,
	awayForm,
) {
	const { lambdaHome, lambdaAway } = estimateLambdasFromForm(
		homeForm.avgScored,
		homeForm.avgConceded,
		awayForm.avgScored,
		awayForm.avgConceded,
	);
	const ml = moneyLineProbs(lambdaHome, lambdaAway);
	const ou = overUnder25Probs(lambdaHome, lambdaAway);
	const ah = asianHandicapTable(lambdaHome, lambdaAway);
	const at = asianTotalsTable(lambdaHome, lambdaAway);
	return {
		version: 1,
		homeTeam: homeCanonical,
		awayTeam: awayCanonical,
		fixture: fixtureRow
			? {
					round: fixtureRow.round,
					matchDate: fixtureRow.match_date,
				}
			: null,
		homeForm,
		awayForm,
		lambdaHome,
		lambdaAway,
		moneyLine: ml,
		ou25: ou,
		asianHandicap: ah,
		asianTotals: at,
	};
}

function formatNum(n, decimals = 2) {
	if (n == null || !Number.isFinite(n)) {
		return '—';
	}
	return n.toFixed(decimals).replace('.', ',');
}

function formatPct(p) {
	if (p == null || !Number.isFinite(p)) {
		return '—';
	}
	return `${formatNum(p * 100, 1)}%`;
}

function formatOddFromProb(p) {
	if (p == null || p <= 0 || !Number.isFinite(p)) {
		return '—';
	}
	return formatNum(1 / p, 2);
}

function formatOddFromExpected(er) {
	if (er == null || er <= 0 || !Number.isFinite(er)) {
		return '—';
	}
	return formatNum(1 / er, 2);
}

function formatHandicap(h) {
	return String(h).replace('.', ',');
}

export function renderPoissonPage(vm, { fromCache = false } = {}) {
	const f = vm.fixture;
	const meta = f
		? `<p class="poisson-meta"><strong>Rodada</strong> ${esc(String(f.round))} · <strong>Data</strong> ${esc(f.matchDate)}</p>`
		: `<p class="poisson-meta">Data e rodada: <em>indisponível</em> (jogo ainda não consta em resultados ou não foi disputado).</p>`;

	const formBlock = (label, form) => `
    <div class="poisson-form">
      <h3>${esc(label)}</h3>
      <p>Jogos na amostra: <strong>${form.n}</strong> · Vitórias: <strong>${form.w}</strong> · Empates: <strong>${form.d}</strong> · Derrotas: <strong>${form.l}</strong></p>
      <p class="poisson-sub">Média de gols marcados: ${formatNum(form.avgScored, 2)} · sofridos: ${formatNum(form.avgConceded, 2)}</p>
    </div>`;

	const ml = vm.moneyLine;
	const ou = vm.ou25;

	const block2 = `
    <div class="card poisson-card">
      <h2>Probabilidades (Poisson)</h2>
      <p class="poisson-sub">λ mandante ≈ ${formatNum(vm.lambdaHome, 3)} · λ visitante ≈ ${formatNum(vm.lambdaAway, 3)}${fromCache ? ' · <span class="cache-tag">cache</span>' : ''}</p>
      <div class="table-wrap">
        <table class="poisson-table">
          <thead>
            <tr>
              <th>Mandante</th>
              <th>Visitante</th>
              <th>1X2 (H / E / A)</th>
              <th>Mais de 2,5</th>
              <th>Menos de 2,5</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>${esc(vm.homeTeam)}</strong></td>
              <td><strong>${esc(vm.awayTeam)}</strong></td>
              <td>${formatPct(ml.home)} (${formatOddFromProb(ml.home)}) / ${formatPct(ml.draw)} (${formatOddFromProb(ml.draw)}) / ${formatPct(ml.away)} (${formatOddFromProb(ml.away)})</td>
              <td>${formatPct(ou.over)} · odd ${formatOddFromProb(ou.over)}</td>
              <td>${formatPct(ou.under)} · odd ${formatOddFromProb(ou.under)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>`;

	const ahRows = vm.asianHandicap.rows
		.map((r) => {
			const fair =
				r.distFair === vm.asianHandicap.fairRowDist && r.distFair < 100
					? ' class="fair-line"'
					: '';
			return `<tr${fair}>
        <td>${formatHandicap(r.handicapHome)}</td>
        <td>${formatHandicap(r.handicapAway)}</td>
        <td>${formatPct(r.eHome)} · ${formatOddFromExpected(r.eHome)}</td>
        <td>${formatPct(r.eAway)} · ${formatOddFromExpected(r.eAway)}</td>
      </tr>`;
		})
		.join('');

	const block3 = `
    <div class="card poisson-card">
      <h2>Handicap asiático (resultado)</h2>
      <p class="poisson-sub">Probabilidade implícita e odd (1 / retorno esperado por unidade apostada no lado). Linha em destaque: mais próxima da odd 2,0 em qualquer lado.</p>
      <div class="table-wrap">
        <table class="poisson-table">
          <thead>
            <tr>
              <th>Handicap mandante</th>
              <th>Handicap visitante</th>
              <th>Mandante</th>
              <th>Visitante</th>
            </tr>
          </thead>
          <tbody>${ahRows}</tbody>
        </table>
      </div>
    </div>`;

	const atRows = vm.asianTotals.rows
		.map((r) => {
			const fair =
				r.distFair === vm.asianTotals.fairRowDist && r.distFair < 100
					? ' class="fair-line"'
					: '';
			return `<tr${fair}>
        <td>${formatHandicap(r.line)}</td>
        <td>${formatPct(r.eOver)} · ${formatOddFromExpected(r.eOver)}</td>
        <td>${formatPct(r.eUnder)} · ${formatOddFromExpected(r.eUnder)}</td>
      </tr>`;
		})
		.join('');

	const block4 = `
    <div class="card poisson-card">
      <h2>Handicap asiático (gols)</h2>
      <p class="poisson-sub">Totais: over e under por linha. Linha em destaque: mais próxima da odd 2,0.</p>
      <div class="table-wrap">
        <table class="poisson-table">
          <thead>
            <tr>
              <th>Linha</th>
              <th>Over</th>
              <th>Under</th>
            </tr>
          </thead>
          <tbody>${atRows}</tbody>
        </table>
      </div>
    </div>`;

	return `
    <h2 style="margin-top:0;">Poisson — ${esc(vm.homeTeam)} × ${esc(vm.awayTeam)}</h2>
    <div class="card poisson-card">
      <h2>Confronto</h2>
      <p><strong>${esc(vm.homeTeam)}</strong> (mandante) × <strong>${esc(vm.awayTeam)}</strong> (visitante)</p>
      ${meta}
      ${formBlock(vm.homeTeam, vm.homeForm)}
      ${formBlock(vm.awayTeam, vm.awayForm)}
    </div>
    ${block2}
    ${block3}
    ${block4}
  `;
}

export function renderPoissonError(message) {
	return `<div class="card"><p class="poisson-error">${esc(message)}</p></div>`;
}
