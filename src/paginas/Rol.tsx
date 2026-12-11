import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, UserPlus, Download, Printer, AlertTriangle, Users, CircleDashed, UserRoundPlus, FileSpreadsheet } from 'lucide-react';
import { useApp, useDados } from '../lib/contexto';
import { salvarArquivoTexto } from '../lib/api';
import type { MembroResumo } from '../lib/tipos';
import { dataBR, hoje } from '../lib/formato';
import { Abas, Avatar, Botao, Cabecalho, Cartao, Carregando, Entrada, FalhaCarga, Selecao, Selo, TOM_SITUACAO, Vazio } from '../components/ui';
import { FormMembro } from '../components/FormMembro';

type Aba = 'comungante' | 'nao_comungante' | 'rol_separado' | 'historico' | 'sem_vinculo';

export function Rol() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const { catalogo, igreja } = useApp();
  const [aba, setAba] = useState<Aba>('comungante');
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState('');
  const novo = params.get('novo') === '1';
  const novoCadastro = params.get('novo') === 'cadastro';

  const { dados: noRol, erro, carregando } = useDados<MembroResumo[]>('/membros?escopo=rol');
  const { dados: historico } = useDados<MembroResumo[]>('/membros?escopo=historico');
  const { dados: semVinculo } = useDados<MembroResumo[]>('/membros?escopo=sem_vinculo');

  const contagem = useMemo(
    () => ({
      comungante: noRol?.filter((m) => m.rol === 'comungante' && m.situacao !== 'rol_separado').length ?? 0,
      nao_comungante: noRol?.filter((m) => m.rol === 'nao_comungante' && m.situacao !== 'rol_separado').length ?? 0,
      rol_separado: noRol?.filter((m) => m.situacao === 'rol_separado').length ?? 0,
      historico: historico?.length ?? 0,
      sem_vinculo: semVinculo?.length ?? 0,
    }),
    [noRol, historico, semVinculo],
  );

  const lista = useMemo(() => {
    let l: MembroResumo[] =
      aba === 'historico' ? historico ?? [] : aba === 'sem_vinculo' ? semVinculo ?? [] : (noRol ?? []).filter((m) => (aba === 'rol_separado' ? m.situacao === 'rol_separado' : m.rol === aba && m.situacao !== 'rol_separado'));
    if (situacao) l = l.filter((m) => m.situacao === situacao);
    const termo = busca.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    if (termo) l = l.filter((m) => [m.nome, m.telefone, m.email, m.congregacao].filter(Boolean).join(' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(termo));
    return l;
  }, [aba, noRol, historico, semVinculo, busca, situacao]);

  const exportarCSV = () => {
    const cab = ['Nome', 'Nascimento', 'Idade', 'Rol', 'Situação', 'Admissão', 'Telefone', 'E-mail', 'Congregação'];
    const linhas = lista.map((m) => [m.nome, dataBR(m.nascimento), m.idade ?? '', m.rol === 'comungante' ? 'Comungante' : m.rol === 'nao_comungante' ? 'Não comungante' : '', m.situacaoRotulo, dataBR(m.dataAdmissao), m.telefone ?? '', m.email ?? '', m.congregacao ?? 'Sede']);
    const csv = [cab, ...linhas].map((l) => l.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(';')).join('\r\n');
    salvarArquivoTexto(`rol-${aba}-${hoje()}.csv`, '﻿' + csv);
  };

  const tituloAba = { comungante: 'Membros comungantes', nao_comungante: 'Membros não comungantes', rol_separado: 'Rol separado', historico: 'Ex-membros (histórico)', sem_vinculo: 'Pessoas sem vínculo de membro' }[aba];

  return (
    <>
      <Cabecalho
        sobretitulo="Constituição da IPB · Capítulo III"
        titulo="Rol de membros"
        subtitulo="A classificação e a situação de cada membro decorrem automaticamente das movimentações registradas."
        acoes={
          <>
            <Botao onClick={exportarCSV} disabled={!lista.length}><Download className="size-4" /> CSV</Botao>
            <Botao onClick={() => window.print()} disabled={!lista.length}><Printer className="size-4" /> Imprimir</Botao>
            <Botao onClick={() => nav('/rol/importar')} title="Trazer membros de uma planilha Excel ou CSV"><FileSpreadsheet className="size-4" /> Importar</Botao>
            <Botao onClick={() => setParams({ novo: 'cadastro' })} title="Frequentador, familiar, criança… sem recepção como membro"><UserRoundPlus className="size-4" /> Cadastrar pessoa</Botao>
            <Botao variante="primario" onClick={() => setParams({ novo: '1' })}><UserPlus className="size-4" /> Receber membro</Botao>
          </>
        }
      />

      <div className="so-impressao mb-4">
        <h1 className="text-xl font-semibold">{igreja?.nome}</h1>
        <p>{tituloAba} — emitido em {dataBR(hoje())} ({lista.length})</p>
      </div>

      <Abas<Aba>
        ativa={aba}
        aoMudar={(a) => { setAba(a); setSituacao(''); }}
        abas={[
          { id: 'comungante', rotulo: 'Comungantes', n: contagem.comungante },
          { id: 'nao_comungante', rotulo: 'Não comungantes', n: contagem.nao_comungante },
          { id: 'rol_separado', rotulo: 'Rol separado', n: contagem.rol_separado },
          { id: 'historico', rotulo: 'Histórico', n: contagem.historico },
          { id: 'sem_vinculo', rotulo: 'Sem vínculo', n: contagem.sem_vinculo },
        ]}
      />

      <div className="nao-imprimir my-4 flex flex-wrap gap-3">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-chumbo-500" />
          <Entrada value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, telefone, e-mail ou congregação" className="pl-9" />
        </div>
        {aba !== 'sem_vinculo' && <Selecao value={situacao} onChange={(e) => setSituacao(e.target.value)} className="w-56">
          <option value="">Todas as situações</option>
          {Object.entries(catalogo?.situacoes ?? {})
            .filter(([k]) => (aba === 'historico' ? ['transferido', 'excluido', 'falecido', 'desligado'].includes(k) : ['plena_comunhao', 'sob_processo', 'afastado'].includes(k)))
            .map(([k, s]) => <option key={k} value={k}>{s.rotulo}</option>)}
        </Selecao>}
      </div>

      {erro ? (
        <FalhaCarga erro={erro} />
      ) : carregando && !noRol ? (
        <Carregando />
      ) : (
        <Cartao className="overflow-hidden [&>div]:p-0">
          {lista.length === 0 ? (
            <Vazio icone={<Users className="size-7" />} titulo={busca ? 'Nada encontrado' : 'Nenhum registro aqui'} texto={busca ? 'Tente outro termo de busca.' : undefined} />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-carvao-700 text-left text-[11px] tracking-wider text-chumbo-500 uppercase">
                  <th className="px-5 py-3 font-medium">Nome</th>
                  <th className="px-3 py-3 font-medium">Idade</th>
                  <th className="px-3 py-3 font-medium">Situação</th>
                  <th className="px-3 py-3 font-medium">{aba === 'historico' ? 'Desligamento' : aba === 'sem_vinculo' ? 'Origem' : 'Admissão'}</th>
                  <th className="px-3 py-3 font-medium">Telefone</th>
                  <th className="nao-imprimir w-10 px-3 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-carvao-700/70">
                {lista.map((m) => (
                  <tr key={m.id} onClick={() => nav(`/membros/${m.id}`)} className="cursor-pointer transition-colors hover:bg-carvao-750">
                    <td className="px-5 py-2.5">
                      <div className="flex items-center gap-3">
                        <span className="nao-imprimir"><Avatar nome={m.nome} tamanho="sm" /></span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-chumbo-200">{m.nome}</p>
                          {m.congregacao && <p className="truncate text-[11px] text-chumbo-500">{m.congregacao}</p>}
                          {m.cadastroAberto && <p className="flex items-center gap-1 text-[11px] text-ouro-400/80"><CircleDashed className="size-3" /> cadastro em aberto</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-chumbo-400 tabular-nums">{m.idade ?? '—'}</td>
                    <td className="px-3 py-2.5">
                      <Selo tom={TOM_SITUACAO[m.situacao]}>{m.situacaoRotulo}</Selo>
                      {m.cartaExpedida && <Selo tom="info" className="ml-1.5">carta expedida</Selo>}
                    </td>
                    <td className="px-3 py-2.5 text-chumbo-400 tabular-nums">
                      {aba === 'historico' ? (
                        <>
                          {dataBR(m.demissao?.data)}
                          <span className="ml-2 text-[11px] text-chumbo-500">{catalogo?.tipos[m.demissao?.tipo ?? '']?.rotulo}</span>
                        </>
                      ) : aba === 'sem_vinculo' ? (
                        <span className="text-[11px]">{m.origem === 'formulario' ? 'Formulário' : m.origem === 'citado' ? 'Citado por familiar' : 'Cadastro manual'}</span>
                      ) : (
                        dataBR(m.dataAdmissao)
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-chumbo-400">{m.telefone ?? '—'}</td>
                    <td className="nao-imprimir px-3 py-2.5 text-right">
                      {m.alertas > 0 && <AlertTriangle className="inline size-4 text-amber-400" aria-label={`${m.alertas} pendência(s)`} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Cartao>
      )}

      <FormMembro
        aberto={novo || novoCadastro}
        apenasCadastro={novoCadastro}
        aoFechar={() => setParams({})}
        aoSalvar={(id) => {
          setParams({});
          nav(`/membros/${id}`);
        }}
      />
    </>
  );
}
