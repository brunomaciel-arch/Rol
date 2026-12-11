// Lista para comunicação: escolher o público e copiar ou exportar os contatos
// (WhatsApp, e-mail, etiquetas), respeitando quem pediu para não receber comunicados.

import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Mail, MessageCircle, Printer, Contact, FileSpreadsheet, ShieldCheck, Users } from 'lucide-react';
import { ponte } from '../lib/api';
import { useDados, useToast } from '../lib/contexto';
import { MESES } from '../lib/formato';
import { Botao, Cabecalho, Caixa, Campo, Cartao, Carregando, Entrada, FalhaCarga, Selecao, Vazio, cx } from '../components/ui';

export interface LinhaContato {
  id: number;
  nome: string;
  familia: string | null;
  casa: string[] | null;
  idade: number | null;
  genero: string | null;
  situacao: string;
  rol: string | null;
  telefone: string | null;
  telefone2: string | null;
  whatsapp: string | null;
  email: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  cep: string | null;
  congregacao: string | null;
}
export interface ListaContatos {
  publico: string;
  total: number;
  comTelefone: number;
  comEmail: number;
  comEndereco: number;
  ocultosOptOut: number;
  linhas: LinhaContato[];
}
interface Opcoes {
  publicos: Record<string, string>;
  grupos: { id: number; nome: string; sigla: string | null; tipo: string }[];
  congregacoes: string[];
}

export interface Filtros {
  publico: string;
  grupo: string;
  oficio: string;
  genero: string;
  idadeMin: string;
  idadeMax: string;
  congregacao: string;
  aniversarioMes: string;
  porFamilia: boolean;
  canal: string;
}
export const FILTROS_PADRAO: Filtros = { publico: 'rol', grupo: '', oficio: '', genero: '', idadeMin: '', idadeMax: '', congregacao: '', aniversarioMes: '', porFamilia: false, canal: '' };

export const consultaFiltros = (f: Filtros) =>
  new URLSearchParams(Object.entries({ ...f, porFamilia: f.porFamilia ? '1' : '' }).filter(([, v]) => v !== '') as [string, string][]).toString();

export const enderecoCompleto = (l: LinhaContato) =>
  [[l.logradouro, l.numero].filter(Boolean).join(', '), l.complemento, l.bairro, [l.cidade, l.uf].filter(Boolean).join('/'), l.cep && `CEP ${l.cep}`].filter(Boolean).join(' – ');

export const telefoneVisivel = (w: string | null) => {
  if (!w) return '';
  const d = w.startsWith('55') ? w.slice(2) : w;
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : w;
};

export function Comunicacao() {
  const nav = useNavigate();
  const toast = useToast();
  const { dados: op } = useDados<Opcoes>('/comunicacao/opcoes');
  const [f, setF] = useState<Filtros>(FILTROS_PADRAO);
  const consulta = consultaFiltros(f);
  const { dados, erro, carregando } = useDados<ListaContatos>(`/comunicacao?${consulta}`, [consulta]);
  const [aviso, setAviso] = useState(false);
  const mudar = (p: Partial<Filtros>) => setF({ ...f, ...p });

  const nomeArquivo = useMemo(() => {
    const partes = [op?.publicos[f.publico] ?? 'Lista'];
    const g = op?.grupos.find((x) => String(x.id) === f.grupo);
    if (g) partes.push(g.sigla ?? g.nome);
    if (f.aniversarioMes) partes.push(`aniversariantes de ${MESES[Number(f.aniversarioMes) - 1]}`);
    return partes.join(' - ').replace(/[()]/g, '');
  }, [f, op]);

  if (erro) return <FalhaCarga erro={erro} />;
  const linhas = dados?.linhas ?? [];

  const copiar = async (texto: string, rotulo: string, n: number) => {
    await navigator.clipboard.writeText(texto);
    toast('ok', `${n} ${rotulo} copiado(s).`);
  };
  const copiarTelefones = () => {
    const l = linhas.filter((x) => x.whatsapp);
    copiar(l.map((x) => `+${x.whatsapp}`).join('\n'), 'telefone(s)', l.length);
  };
  const copiarEmails = () => {
    const l = [...new Set(linhas.map((x) => x.email).filter(Boolean))] as string[];
    copiar(l.join(', '), 'e-mail(s)', l.length);
  };
  const exportar = async (tipo: 'csv' | 'vcf') => {
    if (tipo === 'csv') {
      const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
      const cab = ['Nome', 'Família', 'Celular/WhatsApp', 'Telefone 2', 'E-mail', 'Endereço', 'Bairro', 'Cidade', 'UF', 'CEP', 'Idade', 'Congregação'];
      const csv = '﻿' + [cab, ...linhas.map((l) => [l.nome, l.casa && l.casa.length > 1 ? l.casa.join(', ') : '', telefoneVisivel(l.whatsapp), l.telefone2 ?? '', l.email ?? '', [l.logradouro, l.numero, l.complemento].filter(Boolean).join(', '), l.bairro ?? '', l.cidade ?? '', l.uf ?? '', l.cep ?? '', l.idade ?? '', l.congregacao ?? ''])].map((r) => r.map(esc).join(';')).join('\r\n');
      const r = await ponte().salvarTexto(`${nomeArquivo}.csv`, csv);
      if (r.caminho) toast('ok', `Planilha salva em ${r.caminho}`);
    } else {
      // vCard 3.0: importa nos contatos do celular — base para listas de transmissão do WhatsApp.
      const v = (t: string) => t.replace(/([,;\\])/g, '\\$1');
      const cards = linhas
        .filter((l) => l.whatsapp || l.email)
        .map((l) => ['BEGIN:VCARD', 'VERSION:3.0', `FN:${v(l.nome)}`, `N:${v(l.nome.split(' ').slice(1).join(' '))};${v(l.nome.split(' ')[0])};;;`, l.whatsapp && `TEL;TYPE=CELL:+${l.whatsapp}`, l.email && `EMAIL:${l.email}`, 'CATEGORIES:Igreja', 'END:VCARD'].filter(Boolean).join('\r\n'))
        .join('\r\n');
      const r = await ponte().salvarTexto(`${nomeArquivo}.vcf`, cards);
      if (r.caminho) toast('ok', `Contatos salvos em ${r.caminho}`);
    }
  };
  // Exportar dados pessoais pede uma confirmação (LGPD), uma vez por sessão desta tela.
  const comAviso = (fn: () => void) => () => {
    if (aviso || confirm('Os contatos exportados saem da proteção do Rol. Use-os só para comunicação da igreja, não os repasse a terceiros e apague o arquivo depois do uso. Continuar?')) {
      setAviso(true);
      fn();
    }
  };

  return (
    <>
      <Cabecalho
        sobretitulo="Secretaria"
        titulo="Lista para comunicação"
        subtitulo="Escolha o público e copie os telefones para o WhatsApp, os e-mails para uma mensagem, ou imprima etiquetas e listas."
        acoes={<Botao onClick={() => nav(`/imprimir/comunicacao?${consulta}`)} disabled={!linhas.length}><Printer className="size-4" /> Imprimir lista</Botao>}
      />
      <div className="grid gap-6 lg:grid-cols-[19rem_1fr]">
        <Cartao titulo="Público">
          {!op ? (
            <Carregando />
          ) : (
            <div className="space-y-4">
              <Campo rotulo="Quem">
                <Selecao value={f.publico} onChange={(e) => mudar({ publico: e.target.value })}>
                  {Object.entries(op.publicos).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
                </Selecao>
              </Campo>
              <Campo rotulo="Grupo / sociedade">
                <Selecao value={f.grupo} onChange={(e) => mudar({ grupo: e.target.value })}>
                  <option value="">Qualquer</option>
                  {op.grupos.map((g) => <option key={g.id} value={g.id}>{g.sigla ? `${g.sigla} – ${g.nome.replace(new RegExp(`^${g.sigla}\\s*[-–]?\\s*`), '')}` : g.nome}</option>)}
                </Selecao>
              </Campo>
              <Campo rotulo="Oficiais">
                <Selecao value={f.oficio} onChange={(e) => mudar({ oficio: e.target.value })}>
                  <option value="">Não filtrar</option>
                  <option value="oficiais">Presbíteros e diáconos</option>
                  <option value="presbitero">Presbíteros</option>
                  <option value="diacono">Diáconos</option>
                  <option value="ministro">Pastores</option>
                </Selecao>
              </Campo>
              <div className="grid grid-cols-2 gap-3">
                <Campo rotulo="Gênero">
                  <Selecao value={f.genero} onChange={(e) => mudar({ genero: e.target.value })}>
                    <option value="">Todos</option>
                    <option value="F">Mulheres</option>
                    <option value="M">Homens</option>
                  </Selecao>
                </Campo>
                <Campo rotulo="Aniversário em">
                  <Selecao value={f.aniversarioMes} onChange={(e) => mudar({ aniversarioMes: e.target.value })}>
                    <option value="">Qualquer mês</option>
                    {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </Selecao>
                </Campo>
                <Campo rotulo="Idade de"><Entrada type="number" min={0} value={f.idadeMin} onChange={(e) => mudar({ idadeMin: e.target.value })} /></Campo>
                <Campo rotulo="até"><Entrada type="number" min={0} value={f.idadeMax} onChange={(e) => mudar({ idadeMax: e.target.value })} /></Campo>
              </div>
              {!!op.congregacoes.length && (
                <Campo rotulo="Local">
                  <Selecao value={f.congregacao} onChange={(e) => mudar({ congregacao: e.target.value })}>
                    <option value="">Sede e congregações</option>
                    <option value="sede">Só a sede</option>
                    {op.congregacoes.map((c) => <option key={c}>{c}</option>)}
                  </Selecao>
                </Campo>
              )}
              <Campo rotulo="Só quem tem">
                <Selecao value={f.canal} onChange={(e) => mudar({ canal: e.target.value })}>
                  <option value="">Qualquer contato</option>
                  <option value="telefone">Celular / WhatsApp</option>
                  <option value="email">E-mail</option>
                  <option value="endereco">Endereço</option>
                </Selecao>
              </Campo>
              <Caixa rotulo="Uma linha por família" dica="Um contato por casa (cônjuges e filhos juntos) — bom para correspondência e avisos gerais." checked={f.porFamilia} onChange={(v) => mudar({ porFamilia: v })} />
              <button onClick={() => setF(FILTROS_PADRAO)} className="text-xs text-chumbo-400 hover:text-chumbo-200">Limpar filtros</button>
            </div>
          )}
        </Cartao>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Botao onClick={copiarTelefones} disabled={!dados?.comTelefone}><MessageCircle className="size-4" /> Copiar telefones ({dados?.comTelefone ?? 0})</Botao>
            <Botao onClick={copiarEmails} disabled={!dados?.comEmail}><Mail className="size-4" /> Copiar e-mails ({dados?.comEmail ?? 0})</Botao>
            <Botao onClick={comAviso(() => exportar('vcf'))} disabled={!linhas.length}><Contact className="size-4" /> Contatos (.vcf)</Botao>
            <Botao onClick={comAviso(() => exportar('csv'))} disabled={!linhas.length}><FileSpreadsheet className="size-4" /> Planilha (.csv)</Botao>
          </div>
          <Cartao
            titulo={dados ? `${dados.total} ${f.porFamilia ? 'família(s)/contato(s)' : 'pessoa(s)'}` : 'Contatos'}
            subtitulo={dados ? `${dados.comTelefone} com celular · ${dados.comEmail} com e-mail · ${dados.comEndereco} com endereço` : undefined}
          >
            {carregando && !dados ? (
              <Carregando />
            ) : !linhas.length ? (
              <Vazio icone={<Users className="size-8" />} titulo="Ninguém neste público" texto="Ajuste os filtros ao lado." />
            ) : (
              <div className="max-h-[62vh] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-carvao-800">
                    <tr className="border-b border-carvao-700 text-left text-[11px] tracking-wider text-chumbo-500 uppercase">
                      <th className="py-2 pr-3 font-medium">Nome</th>
                      <th className="py-2 pr-3 font-medium">Celular</th>
                      <th className="py-2 pr-3 font-medium">E-mail</th>
                      <th className="py-2 font-medium">Bairro</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linhas.map((l) => (
                      <tr key={l.id} className="border-b border-carvao-700/50">
                        <td className="py-1.5 pr-3">
                          <Link to={`/membros/${l.id}`} className="text-chumbo-100 hover:text-ouro-300">{l.nome}</Link>
                          {l.casa && l.casa.length > 1 && <span className="block text-[11px] text-chumbo-500">{l.familia}: {l.casa.map((n) => n.split(' ')[0]).join(', ')}</span>}
                        </td>
                        <td className={cx('py-1.5 pr-3 text-xs tabular-nums', !l.whatsapp && 'text-chumbo-600')}>{telefoneVisivel(l.whatsapp) || 'sem celular'}</td>
                        <td className={cx('py-1.5 pr-3 text-xs', !l.email && 'text-chumbo-600')}>{l.email ?? '—'}</td>
                        <td className="py-1.5 text-xs text-chumbo-400">{l.bairro ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Cartao>
          <p className="flex gap-2 text-xs text-chumbo-500">
            <ShieldCheck className="size-4 shrink-0 text-ouro-500" />
            <span>
              Quem pediu para não receber comunicados fica fora da lista{dados?.ocultosOptOut ? ` (${dados.ocultosOptOut} neste público)` : ''} — marque na ficha da pessoa, em “Editar dados”. Membros em rol separado e falecidos nunca aparecem. Os telefones são copiados no formato internacional (+55…), aceito pelo WhatsApp.
            </span>
          </p>
          <p className="flex gap-2 text-xs text-chumbo-500"><Copy className="size-4 shrink-0" /> Para um aviso pelo WhatsApp: importe o arquivo .vcf nos contatos do celular e crie uma lista de transmissão — só recebe quem também tem o número da igreja salvo.</p>
        </div>
      </div>
    </>
  );
}
