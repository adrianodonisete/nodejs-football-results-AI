const MONTH_MAP = {
  Jan: "01",
  Feb: "02",
  Mar: "03",
  Apr: "04",
  May: "05",
  Jun: "06",
  Jul: "07",
  Aug: "08",
  Sep: "09",
  Oct: "10",
  Nov: "11",
  Dec: "12"
};

function isMatchdayHeader(line) {
  return /^»\s*Matchday\s+\d+/i.test(line);
}

function getMatchdayNumber(line) {
  const match = line.match(/^»\s*Matchday\s+(\d+)/i);
  return match ? Number(match[1]) : null;
}

function isDateLine(line) {
  return /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+[A-Za-z]{3}\/\d{1,2}(?:\s+\d{4})?$/.test(line);
}

function parseMatchLine(line) {
  const match = line.match(
    /^(?:(\d{1,2}\.\d{2})\s+)?(.+?)\s+v\s+(.+?)\s+(\d+)-(\d+)(?:\s+\((\d+)-(\d+)\))?$/
  );

  if (!match) {
    return null;
  }

  const [, timePart, homeTeam, awayTeam, homeGoals, awayGoals, htHome, htAway] = match;

  return {
    time: timePart || null,
    homeTeam: homeTeam.trim(),
    awayTeam: awayTeam.trim(),
    homeGoals: Number(homeGoals),
    awayGoals: Number(awayGoals),
    homeHT: htHome != null ? Number(htHome) : null,
    awayHT: htAway != null ? Number(htAway) : null
  };
}

export function formatMatchDateTime(dateLine, timeDot) {
  const m = dateLine.match(/^[A-Za-z]{3}\s+([A-Za-z]{3})\/(\d{1,2})(?:\s+(\d{4}))?/);
  if (!m) {
    return dateLine;
  }

  const [, mon, day, year] = m;
  const mm = MONTH_MAP[mon];
  if (!mm) {
    return dateLine;
  }

  const y = year || "2026";
  const dd = String(day).padStart(2, "0");
  const datePart = `${y}-${mm}-${dd}`;

  if (!timeDot) {
    return datePart;
  }

  const parts = timeDot.split(".");
  const h = String(parts[0]).padStart(2, "0");
  const min = String(parts[1] || "00").padStart(2, "0");
  return `${datePart} ${h}:${min}`;
}

export function parseMatchdaySections(content) {
  const lines = content.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const sections = [];
  let currentSection = null;
  let currentDate = null;

  for (const line of lines) {
    if (isMatchdayHeader(line)) {
      if (currentSection) {
        sections.push(currentSection);
      }

      currentSection = {
        matchday: getMatchdayNumber(line),
        entries: []
      };
      currentDate = null;
      continue;
    }

    if (!currentSection) {
      continue;
    }

    if (isDateLine(line)) {
      currentDate = line;
      continue;
    }

    const parsedMatch = parseMatchLine(line);
    if (!parsedMatch) {
      continue;
    }

    currentSection.entries.push({
      date: currentDate || "Sem data",
      ...parsedMatch
    });
  }

  if (currentSection) {
    sections.push(currentSection);
  }

  return sections;
}

export function flattenFinishedMatches(sections) {
  const rows = [];
  for (const section of sections) {
    for (const entry of section.entries) {
      rows.push({
        round: section.matchday,
        match_date: formatMatchDateTime(entry.date, entry.time),
        home_team: entry.homeTeam,
        away_team: entry.awayTeam,
        home_goals_full_time: entry.homeGoals,
        away_goals_full_time: entry.awayGoals,
        home_goals_half_time: entry.homeHT,
        away_goals_half_time: entry.awayHT
      });
    }
  }
  return rows;
}

export function formatSections(sections) {
  return sections
    .map((section) => {
      const lines = [`Rodada ${section.matchday}`];
      let lastDate = null;

      for (const match of section.entries) {
        if (match.date !== lastDate) {
          lines.push(`  ${match.date}`);
          lastDate = match.date;
        }

        lines.push(
          `    ${match.homeTeam} ${match.homeGoals} x ${match.awayGoals} ${match.awayTeam}`
        );
      }

      return lines.join("\n");
    })
    .join("\n\n");
}
