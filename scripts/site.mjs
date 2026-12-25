// Monta o site de apresentação (pasta site/) em _site/, com os links da versão mais recente
// publicada nas Releases do GitHub.
//
//   npm run site                        busca a versão mais recente na API do GitHub
//   npm run site -- --release r.json    usa um arquivo com a resposta da API (sem rede)
//
// O workflow .github/workflows/site.yml roda isto a cada mudança no site e a cada Release.

import fs from 'node:fs';
import path from 'node:path';

const repo = process.env.GITHUB_REPOSITORY || 'brunomaciel-arch/Rol';
const [dono, nome] = repo.split('/');
const site = `${(process.env.SITE_URL || `https://${dono.toLowerCase()}.github.io/${nome}`).replace(/\/+$/, '')}/`;
const i = process.argv.indexOf('--release');

async function versaoRecente() {
  if (i > 0) return JSON.parse(fs.readFileSync(process.argv[i + 1], 'utf8'));
  const headers = { accept: 'application/vnd.github+json', ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
  const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers });
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status} ao procurar a versão mais recente.`);
  return r.json();
}

const v = await versaoRecente();
const arquivo = (final) => {
  const a = v.assets.find((x) => x.name.endsWith(final));
  if (!a) throw new Error(`A versão ${v.tag_name} não tem o arquivo …${final}.`);
  return a;
};
const [inst, port, linux] = ['-instalador.exe', '-portatil.exe', '-linux.AppImage'].map(arquivo);
const mb = (a) => `${Math.round(a.size / 1e6)} MB`;
const valores = {
  SITE: site,
  REPO: `https://github.com/${repo}`,
  VERSAO: v.tag_name.replace(/^v/, ''),
  DATA: new Date(v.published_at).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' }),
  URL_INSTALADOR: inst.browser_download_url,
  URL_PORTATIL: port.browser_download_url,
  URL_LINUX: linux.browser_download_url,
  TAM_INSTALADOR: mb(inst),
  TAM_PORTATIL: mb(port),
  TAM_LINUX: mb(linux),
};
const escapar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

fs.rmSync('_site', { recursive: true, force: true });
fs.cpSync('site', '_site', { recursive: true });
const html = fs.readFileSync(path.join('site', 'index.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in valores)) throw new Error(`Campo desconhecido em site/index.html: ${k}`);
  return escapar(valores[k]);
});
fs.writeFileSync(path.join('_site', 'index.html'), html);
console.log(`Site montado em _site/ com o Rol ${valores.VERSAO} (${valores.DATA}) para ${site}`);
