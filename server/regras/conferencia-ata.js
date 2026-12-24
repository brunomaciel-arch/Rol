// Conferência da ata antes de lavrar: procura, no texto final (que pode ter sido ajustado à mão), os
// enganos que costumam obrigar a um auto de correção. Só avisa; quem decide é o secretário.

import { porExtenso, porExtensoFem, horaPorExtenso, diaPorExtenso, horaExtenso, dataBR } from '../modelos.js';
import { semDestaques } from './formato-ata.js';

const NUMERAIS = new Set('zero um uma dois duas três quatro cinco seis sete oito nove dez onze doze treze quatorze catorze quinze dezesseis dezessete dezoito dezenove vinte trinta quarenta cinquenta sessenta setenta oitenta noventa cem cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos mil primeiro'.split(' '));
const normal = (t) => t.toLowerCase().replace(/\bcatorze\b/g, 'quatorze').replace(/\s+/g, ' ').trim();
const nomeBase = (n) => String(n || '').replace(/^(rev|presb|pb|pr|diác|diac)\.?\s+/i, '').trim().toLowerCase();

/** Últimas palavras antes de um parêntese, enquanto forem numerais (ou "e"). */
function numeraisAntes(t) {
  const p = normal(t).split(' ');
  const r = [];
  while (p.length && (NUMERAIS.has(p.at(-1)) || (p.at(-1) === 'e' && r.length))) r.unshift(p.pop());
  while (r[0] === 'e') r.shift();
  return r.join(' ');
}

export function conferirAta({ texto, notas = [], dados = {}, data, hora_inicio, hora_fim, tipo }) {
  const avisos = [];
  const avisar = (mensagem, trecho) => avisos.push({ mensagem, trecho: trecho ? trecho.replace(/\[\^\d+\]/g, '').trim() : null });
  const bruto = semDestaques(texto).replace(/\s+/g, ' ');
  const t = bruto.replace(/\[\^\d+\]/g, '');
  const antes = (i, n = 110) => t.slice(Math.max(0, i - n), i);

  // 1. Por extenso × algarismos: horas, datas e números.
  for (const m of t.matchAll(/\((\d{1,2})h(\d{2})?m?\)/g)) {
    const a = normal(antes(m.index));
    const escrito = a.match(/((?:[\p{L}]+ ){1,4}horas?(?: e (?:[\p{L}]+ ){1,3}minutos?)?)$/u)?.[1];
    const certo = horaPorExtenso(`${m[1].padStart(2, '0')}:${m[2] ?? '00'}`);
    if (escrito && !a.endsWith(certo)) avisar(`A hora por extenso não confere com ${m[0].slice(1, -1)} (“${certo}”).`, antes(m.index, 50) + m[0]);
  }
  for (const m of t.matchAll(/\((\d{2})\/(\d{2})\/(\d{4})\)/g)) {
    const a = normal(antes(m.index)).replace(/[.,;]$/, '').trim();
    const certo = diaPorExtenso(`${m[3]}-${m[2]}-${m[1]}`);
    if (/ de [\p{L}ç]+ de [\p{L} ]+$/u.test(a) && !a.endsWith(certo)) avisar(`A data por extenso não confere com ${m[0].slice(1, -1)} (“${certo}”).`, antes(m.index, 70) + m[0]);
  }
  for (const m of t.matchAll(/\((?:R\$ ?)?([\d.]{1,6})(?:,00)?\)/g)) {
    const n = Number(m[1].replace(/\./g, ''));
    if (!Number.isFinite(n) || n > 9999) continue;
    const escrito = numeraisAntes(antes(m.index).replace(/\s(reais|real)\s*$/i, ''));
    if (escrito && ![porExtenso(n), porExtensoFem(n)].includes(escrito) && !(n === 1 && escrito === 'primeiro')) avisar(`O número por extenso (“${escrito}”) não confere com ${m[0]}.`, antes(m.index, 40) + m[0]);
  }
  for (const m of t.matchAll(/\b(\d{1,4}) \(([\p{L} ]+)\)/gu)) {
    const e = normal(m[2]);
    if (e.split(' ').every((p) => NUMERAIS.has(p) || p === 'e') && ![porExtenso(Number(m[1])), porExtensoFem(Number(m[1]))].includes(e)) avisar(`O número ${m[1]} não confere com o extenso “${m[2]}”.`, m[0]);
  }

  // 2. Notas de rodapé: uma para cada marca, em sequência a partir de 1 (art. 6º §9º, I).
  const marcas = [...bruto.matchAll(/\[\^(\d+)\]/g)].map((m) => Number(m[1]));
  if (marcas.some((n, i) => n !== i + 1)) avisar('As notas de rodapé não estão em sequência a partir de 1 (art. 6º §9º, I).');
  if (marcas.length !== notas.length) avisar(`O texto chama ${marcas.length} nota(s) de rodapé, mas há ${notas.length} escrita(s).`);
  if (notas.some((n) => !String(n).trim())) avisar('Há nota de rodapé vazia.');

  if (tipo !== 'auto') {
    // 3. Texto e notas × dados da reunião.
    const horasDe = (s) => [...String(s ?? '').matchAll(/(\d{1,2})h(\d{2})?/g)].map((m) => `${m[1].padStart(2, '0')}:${m[2] ?? '00'}`);
    const datasDe = (s) => [...String(s ?? '').matchAll(/\d{2}\/\d{2}\/\d{4}/g)].map((m) => m[0]);
    if (data && datasDe(notas[0]).some((d) => d !== dataBR(data))) avisar(`A primeira nota traz data diferente da reunião (${dataBR(data)}).`, notas[0]);
    if (hora_inicio && horasDe(notas[0]).some((h) => h !== hora_inicio)) avisar(`A primeira nota traz hora de início diferente de ${horaExtenso(hora_inicio)}.`, notas[0]);
    const ultima = notas.at(-1);
    if (hora_fim && horasDe(ultima).some((h) => h !== hora_fim)) avisar(`A nota de encerramento traz hora diferente do término (${horaExtenso(hora_fim)}).`, ultima);
    if (hora_fim && texto && !horasDe(t).includes(hora_fim)) avisar(`O texto não registra a hora de término (${horaExtenso(hora_fim)}), exigida no art. 10 §8º.`);
    if (hora_inicio && hora_fim && hora_fim < hora_inicio && hora_fim > '04:00') avisar(`O término (${horaExtenso(hora_fim)}) é anterior ao início (${horaExtenso(hora_inicio)}).`);

    // 4. Presenças e votos.
    const presentes = (dados.presentes || []).filter((p) => p.presente !== false);
    const nomes = new Set(presentes.map((p) => nomeBase(p.nome)));
    for (const a of dados.ausentes || []) if (a.nome && nomes.has(nomeBase(a.nome))) avisar(`${a.nome} aparece como presente e como ausente.`);
    const votantes = presentes.filter((p) => ['pastor', 'presbitero'].includes(p.funcao)).length;
    for (const i of dados.itens || []) {
      const v = i.votacao;
      const total = (Number(v?.favor) || 0) + (Number(v?.contra) || 0) + (Number(v?.abstencao) || 0);
      const nome = i.titulo?.trim() || 'sem título';
      if (v?.modo === 'votos' && total > votantes) avisar(`“${nome}”: ${total} votos, mas há ${votantes} membro(s) do Conselho presente(s).`);
      if (v?.modo && !(i.resolucao || '').trim()) avisar(`“${nome}”: há votação, mas falta a resolução.`);
      if ((i.texto || '').trim() && !(i.resolucao || '').trim()) avisar(`“${nome}” não tem resolução. Confira se nada foi resolvido (art. 10 §7º).`);
    }
  }

  // 5. Documentos com o mesmo número e palavras repetidas.
  const docs = [...t.matchAll(/Doc\. nº (\d+) –/g)].map((m) => m[1]);
  for (const n of new Set(docs.filter((d, i) => docs.indexOf(d) !== i))) avisar(`Há mais de um documento com o nº ${n}.`);
  for (const m of t.matchAll(/(?<!\p{L})(\p{L}{2,}) \1(?!\p{L})/giu)) avisar(`Palavra repetida: “${m[0]}”.`, t.slice(Math.max(0, m.index - 25), m.index + m[0].length + 25));
  return avisos;
}
