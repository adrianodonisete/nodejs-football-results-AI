export function esc(s) {
	return String(s ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

const baseStyle = `
  * { box-sizing: border-box; }
  body { font-family: system-ui, sans-serif; margin: 0; line-height: 1.5; color: #1a1a1a; background: #f6f7f9; }
  header { background: #0d3b2c; color: #fff; padding: 1rem 1.25rem; }
  header h1 { margin: 0; font-size: 1.35rem; font-weight: 600; }
  nav { background: #fff; border-bottom: 1px solid #e2e4e8; padding: 0.5rem 1.25rem; }
  nav a { color: #0d3b2c; text-decoration: none; margin-right: 1.25rem; font-weight: 500; }
  nav a:hover { text-decoration: underline; }
  main { padding: 1.25rem; max-width: 1100px; margin: 0 auto; }
  .card { background: #fff; border-radius: 8px; padding: 1rem 1.25rem; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
  table { width: 100%; border-collapse: collapse; font-size: 0.95rem; }
  th, td { text-align: left; padding: 0.6rem 0.5rem; border-bottom: 1px solid #eee; vertical-align: top; }
  th { font-weight: 600; color: #444; }
  th.resultado, td.resultado { text-align: center; }
  .ht { font-size: 0.78rem; color: #666; margin-top: 0.2rem; }
  ul.leagues { margin: 0; padding-left: 1.25rem; }
`;

export function page(title, bodyHtml) {
	return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} - NodeJS</title>
  <style>${baseStyle}</style>
</head>
<body>
  <header><h1>Futebol Brasil 2026</h1></header>
  <nav>
    <a href="/">Home</a>
    <a href="/br-league-2026/results">Resultados da Serie A 2026</a>
  </nav>
  <main>
    ${bodyHtml}
  </main>
</body>
</html>`;
}
