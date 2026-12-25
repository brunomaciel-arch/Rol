// Site do Rol. Sem JavaScript a página já funciona: os links são gravados na publicação
// (scripts/site.mjs). Aqui eles são conferidos com a versão mais recente do GitHub.
'use strict';
document.documentElement.classList.add('com-js');

// ---------------------------------------------------------------- versão mais recente
const REPO = 'brunomaciel-arch/Rol';
const TIPOS = { instalador: /-instalador\.exe$/, portatil: /-portatil\.exe$/, linux: /-linux\.AppImage$/ };
const todos = (s) => document.querySelectorAll(s);

async function atualizarVersao() {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { accept: 'application/vnd.github+json' } });
  if (!r.ok) return;
  const v = await r.json();
  const achados = {};
  for (const [tipo, nome] of Object.entries(TIPOS)) {
    const a = v.assets.find((x) => nome.test(x.name));
    // Só troca se os três arquivos existirem e forem mesmo deste repositório.
    if (!a || !a.browser_download_url.toLowerCase().startsWith(`https://github.com/${REPO}/releases/download/`.toLowerCase())) return;
    achados[tipo] = a;
  }
  for (const [tipo, a] of Object.entries(achados)) {
    todos(`[data-arquivo="${tipo}"]`).forEach((e) => (e.href = a.browser_download_url));
    todos(`[data-tamanho="${tipo}"]`).forEach((e) => (e.textContent = `${Math.round(a.size / 1e6)} MB`));
  }
  todos('[data-versao]').forEach((e) => (e.textContent = v.tag_name.replace(/^v/, '')));
  const data = new Date(v.published_at).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' });
  todos('[data-data]').forEach((e) => (e.textContent = data));
}
atualizarVersao().catch(() => {}); // sem resposta do GitHub: valem os links gravados

// ---------------------------------------------------------------- sistema de quem visita
const ua = navigator.userAgent;
const celular = /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
if (!celular && /Linux|X11/.test(ua)) {
  const p = document.getElementById('principal');
  const a = document.getElementById('alternativo');
  [p.dataset.arquivo, a.dataset.arquivo] = [a.dataset.arquivo, p.dataset.arquivo];
  [p.href, a.href] = [a.href, p.href];
  p.querySelector('[data-rotulo]').textContent = 'Baixar para Linux';
  a.textContent = 'Windows';
}
if (celular) {
  document.querySelector('.no-celular').hidden = false;
  const b = document.getElementById('enviar');
  b.addEventListener('click', async () => {
    const url = document.querySelector('link[rel=canonical]').href;
    try {
      if (navigator.share) await navigator.share({ title: 'Rol, secretaria da igreja presbiteriana', url });
      else {
        await navigator.clipboard.writeText(url);
        b.textContent = 'Link copiado';
      }
    } catch (e) {
      if (e.name !== 'AbortError') b.textContent = url;
    }
  });
}

// ---------------------------------------------------------------- oferta
document.getElementById('copiar-pix').addEventListener('click', async () => {
  const chave = document.getElementById('chave-pix');
  const retorno = document.querySelector('.nicho .retorno');
  try {
    await navigator.clipboard.writeText(chave.textContent);
    retorno.textContent = 'Chave copiada. Agora é só colar no Pix do seu banco.';
  } catch {
    getSelection().selectAllChildren(chave);
    retorno.textContent = 'Chave selecionada. Copie e cole no Pix do seu banco.';
  }
});

// ---------------------------------------------------------------- passeio pelas telas (telas largas)
const passeio = document.querySelector('.passeio');
const artigos = [...passeio.querySelectorAll('article')];
const abas = document.createElement('div');
abas.className = 'abas';
abas.setAttribute('role', 'tablist');
abas.setAttribute('aria-label', 'Recursos do Rol');
abas.setAttribute('aria-orientation', 'vertical');
const botoes = artigos.map((art, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.id = `aba-${i}`;
  b.setAttribute('role', 'tab');
  b.setAttribute('aria-controls', `tela-${i}`);
  const t = document.createElement('b');
  t.textContent = art.querySelector('h3').textContent;
  const d = document.createElement('span');
  d.textContent = art.querySelector('p').textContent;
  b.append(t, d);
  b.addEventListener('click', () => mostrar(i));
  art.id = `tela-${i}`;
  abas.append(b);
  return b;
});
function mostrar(n) {
  artigos.forEach((a, i) => a.classList.toggle('ativa', i === n));
  botoes.forEach((b, i) => {
    b.setAttribute('aria-selected', String(i === n));
    b.tabIndex = i === n ? 0 : -1;
  });
}
abas.addEventListener('keydown', (e) => {
  const atual = botoes.indexOf(document.activeElement);
  const n = { ArrowDown: atual + 1, ArrowUp: atual - 1, Home: 0, End: botoes.length - 1 }[e.key];
  if (n === undefined || atual < 0) return;
  e.preventDefault();
  const alvo = (n + botoes.length) % botoes.length;
  mostrar(alvo);
  botoes[alvo].focus();
});
passeio.prepend(abas);
mostrar(0);
