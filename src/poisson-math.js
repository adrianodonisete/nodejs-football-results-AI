/**
 * Poisson score model + mercados derivados (1X2, O/U 2,5, AH, totais asiáticos).
 */

const MAX_GOALS = 12;

function logFactorial(n) {
	if (n <= 1) {
		return 0;
	}
	let s = 0;
	for (let i = 2; i <= n; i++) {
		s += Math.log(i);
	}
	return s;
}

export function poissonPmf(k, lambda) {
	if (lambda <= 0) {
		return k === 0 ? 1 : 0;
	}
	if (k < 0) {
		return 0;
	}
	return Math.exp(k * Math.log(lambda) - lambda - logFactorial(k));
}

function buildJointProbs(lambdaHome, lambdaAway) {
	const p = [];
	let sum = 0;
	for (let i = 0; i <= MAX_GOALS; i++) {
		p[i] = [];
		const pi = poissonPmf(i, lambdaHome);
		for (let j = 0; j <= MAX_GOALS; j++) {
			const v = pi * poissonPmf(j, lambdaAway);
			p[i][j] = v;
			sum += v;
		}
	}
	// renorm por truncagem
	if (sum > 0 && sum < 0.9999) {
		for (let i = 0; i <= MAX_GOALS; i++) {
			for (let j = 0; j <= MAX_GOALS; j++) {
				p[i][j] /= sum;
			}
		}
	}
	return p;
}

export function moneyLineProbs(lambdaHome, lambdaAway) {
	const joint = buildJointProbs(lambdaHome, lambdaAway);
	let ph = 0;
	let pd = 0;
	let pa = 0;
	for (let i = 0; i <= MAX_GOALS; i++) {
		for (let j = 0; j <= MAX_GOALS; j++) {
			const pr = joint[i][j];
			if (i > j) {
				ph += pr;
			} else if (i === j) {
				pd += pr;
			} else {
				pa += pr;
			}
		}
	}
	return { home: ph, draw: pd, away: pa };
}

export function overUnder25Probs(lambdaHome, lambdaAway) {
	const joint = buildJointProbs(lambdaHome, lambdaAway);
	let over = 0;
	for (let i = 0; i <= MAX_GOALS; i++) {
		for (let j = 0; j <= MAX_GOALS; j++) {
			if (i + j > 2.5) {
				over += joint[i][j];
			}
		}
	}
	return { over, under: 1 - over };
}

function unitPayoutHome(D, h) {
	const M = D + h;
	if (Number.isInteger(h) && Math.abs(M) < 1e-10) {
		return 0;
	}
	if (M > 0) {
		return 1;
	}
	return -1;
}

function asianHomePayout(D, h) {
	const k = Math.round(h * 4);
	if (k % 2 !== 0) {
		return (
			0.5 * unitPayoutHome(D, h - 0.25) +
			0.5 * unitPayoutHome(D, h + 0.25)
		);
	}
	return unitPayoutHome(D, h);
}

function unitPayoutOver(total, line) {
	const k = Math.round(line * 4);
	if (k % 2 !== 0) {
		return (
			0.5 * unitPayoutOver(total, line - 0.25) +
			0.5 * unitPayoutOver(total, line + 0.25)
		);
	}
	const isHalfGoal =
		Math.abs(2 * line - Math.round(2 * line)) < 1e-9 &&
		Math.abs(line % 1) > 1e-9;
	if (isHalfGoal) {
		return total > line ? 1 : -1;
	}
	if (total > line) {
		return 1;
	}
	if (total === line) {
		return 0;
	}
	return -1;
}

function unitPayoutUnder(total, line) {
	const k = Math.round(line * 4);
	if (k % 2 !== 0) {
		return (
			0.5 * unitPayoutUnder(total, line - 0.25) +
			0.5 * unitPayoutUnder(total, line + 0.25)
		);
	}
	const isHalfGoal =
		Math.abs(2 * line - Math.round(2 * line)) < 1e-9 &&
		Math.abs(line % 1) > 1e-9;
	if (isHalfGoal) {
		return total < line ? 1 : -1;
	}
	if (total < line) {
		return 1;
	}
	if (total === line) {
		return 0;
	}
	return -1;
}

function expectedAsianHome(lambdaHome, lambdaAway, h) {
	const joint = buildJointProbs(lambdaHome, lambdaAway);
	let e = 0;
	for (let i = 0; i <= MAX_GOALS; i++) {
		for (let j = 0; j <= MAX_GOALS; j++) {
			e += joint[i][j] * asianHomePayout(i - j, h);
		}
	}
	return e;
}

function expectedAsianAway(lambdaHome, lambdaAway, ha) {
	const joint = buildJointProbs(lambdaHome, lambdaAway);
	let e = 0;
	for (let i = 0; i <= MAX_GOALS; i++) {
		for (let j = 0; j <= MAX_GOALS; j++) {
			const D = i - j;
			e += joint[i][j] * asianHomePayout(-D, ha);
		}
	}
	return e;
}

function expectedOver(lambdaHome, lambdaAway, line) {
	const joint = buildJointProbs(lambdaHome, lambdaAway);
	let e = 0;
	for (let i = 0; i <= MAX_GOALS; i++) {
		for (let j = 0; j <= MAX_GOALS; j++) {
			const t = i + j;
			e += joint[i][j] * unitPayoutOver(t, line);
		}
	}
	return e;
}

function expectedUnder(lambdaHome, lambdaAway, line) {
	const joint = buildJointProbs(lambdaHome, lambdaAway);
	let e = 0;
	for (let i = 0; i <= MAX_GOALS; i++) {
		for (let j = 0; j <= MAX_GOALS; j++) {
			const t = i + j;
			e += joint[i][j] * unitPayoutUnder(t, line);
		}
	}
	return e;
}

export function oddFromExpectedReturn(er) {
	if (er <= 0 || !Number.isFinite(er)) {
		return null;
	}
	return 1 / er;
}

export const ASIAN_HANDICAP_HOME_LINES = [
	-2, -1.75, -1.5, -1.25, -1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1, 1.25, 1.5,
	1.75, 2,
];

export const ASIAN_TOTAL_LINES = [3.5, 3.25, 3, 2.75, 2.5, 2.25, 2, 1.75, 1.5];

export function asianHandicapTable(lambdaHome, lambdaAway) {
	const rows = [];
	for (const hHome of ASIAN_HANDICAP_HOME_LINES) {
		const hAway = -hHome;
		const eHome = expectedAsianHome(lambdaHome, lambdaAway, hHome);
		const eAway = expectedAsianAway(lambdaHome, lambdaAway, hAway);
		const oddHome = oddFromExpectedReturn(eHome);
		const oddAway = oddFromExpectedReturn(eAway);
		const d = Math.min(
			oddHome == null ? 999 : Math.abs(oddHome - 2),
			oddAway == null ? 999 : Math.abs(oddAway - 2),
		);
		rows.push({
			handicapHome: hHome,
			handicapAway: hAway,
			eHome,
			eAway,
			oddHome,
			oddAway,
			distFair: d,
		});
	}
	const best = Math.min(...rows.map((r) => r.distFair));
	return { rows, fairRowDist: best };
}

export function asianTotalsTable(lambdaHome, lambdaAway) {
	const rows = [];
	for (const line of ASIAN_TOTAL_LINES) {
		const eOver = expectedOver(lambdaHome, lambdaAway, line);
		const eUnder = expectedUnder(lambdaHome, lambdaAway, line);
		const oddOver = oddFromExpectedReturn(eOver);
		const oddUnder = oddFromExpectedReturn(eUnder);
		const d = Math.min(
			oddOver == null ? 999 : Math.abs(oddOver - 2),
			oddUnder == null ? 999 : Math.abs(oddUnder - 2),
		);
		rows.push({
			line,
			eOver,
			eUnder,
			oddOver,
			oddUnder,
			distFair: d,
		});
	}
	const best = Math.min(...rows.map((r) => r.distFair));
	return { rows, fairRowDist: best };
}

export function estimateLambdasFromForm(avgScoredHome, avgConcededHome, avgScoredAway, avgConcededAway) {
	const floor = 0.25;
	const lh = Math.max(floor, (avgScoredHome + avgConcededAway) / 2);
	const la = Math.max(floor, (avgScoredAway + avgConcededHome) / 2);
	return { lambdaHome: lh, lambdaAway: la };
}
