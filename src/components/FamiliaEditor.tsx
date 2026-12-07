// Família no cadastro: cônjuge, pai, mãe e filhos.
// Cada familiar pode ser uma pessoa já cadastrada, cadastrado junto (com os dados que se souber)
// ou deixado EM ABERTO — só o nome, para ser aproveitado depois (completado no app ou pelo
// formulário da própria pessoa), sem duplicar o registro.

import { useMemo } from 'react';
import { Plus, X, CircleDashed } from 'lucide-react';
import type { Familia, Familiar, Opcao, RefFamiliar } from '../lib/tipos';
import { hoje } from '../lib/formato';
import { Botao, Campo, Entrada, Selecao, Selo, cx } from './ui';

export type Modo = '' | 'existente' | 'novo' | 'aberto';
export interface DadosFamiliar {
  nome: string;
  nascimento: string;
  genero: string;
  telefone: string;
  email: string;
}
export interface EstadoFamiliar {
  chave: string;
  modo: Modo;
  id: number | null;
  dados: DadosFamiliar;
  aberto?: boolean; // pessoa existente com cadastro em aberto (só exibição)
}
type Papel = 'conjuge' | 'pai' | 'mae';
export interface EstadoFamilia {
  conjuge: EstadoFamiliar;
  pai: EstadoFamiliar;
  mae: EstadoFamiliar;
  filhos: EstadoFamiliar[];
  legado: Partial<Record<Papel, string | null>>; // nomes digitados em versões antigas, sem cadastro
  sujo: (Papel | 'filhos')[];
}

const VAZIO: DadosFamiliar = { nome: '', nascimento: '', genero: '', telefone: '', email: '' };
let seq = 0;
const nova = (modo: Modo = '', f?: Familiar | null): EstadoFamiliar => ({
  chave: `f${++seq}`,
  modo: f ? 'existente' : modo,
  id: f?.id ?? null,
  dados: { ...VAZIO },
  aberto: f?.cadastro_aberto,
});

export function familiaInicial(f?: Familia | null): EstadoFamilia {
  return {
    conjuge: nova('', f?.conjuge),
    pai: nova('', f?.pai),
    mae: nova('', f?.mae),
    filhos: (f?.filhos ?? []).map((x) => nova('existente', x)),
    legado: { conjuge: f?.conjuge_nome, pai: f?.pai_nome, mae: f?.mae_nome },
    sujo: [],
  };
}

function ref(e: EstadoFamiliar): RefFamiliar | null {
  if (e.modo === 'existente') return e.id ? { id: e.id } : null;
  if (e.modo === 'novo' || e.modo === 'aberto') {
    const novo = Object.fromEntries(Object.entries(e.dados).filter(([, v]) => v)) as Record<string, string>;
    return { novo, ...(e.modo === 'aberto' ? { aberto: true } : {}) };
  }
  return null;
}

/** O que enviar ao salvar: só o que foi alterado (o resto da família fica como está). */
export function familiaParaEnvio(e: EstadoFamilia) {
  const r: Record<string, unknown> = {};
  for (const k of e.sujo) {
    if (k === 'filhos') r.filhos = e.filhos.map(ref).filter(Boolean);
    else r[k] = ref(e[k]);
  }
  return Object.keys(r).length ? r : undefined;
}

/** Problemas que impedem salvar. */
export function problemasFamilia(e: EstadoFamilia): string[] {
  const p: string[] = [];
  const checar = (x: EstadoFamiliar, rotulo: string) => {
    if (x.modo === 'existente' && !x.id) p.push(`${rotulo}: escolha a pessoa.`);
    if ((x.modo === 'novo' || x.modo === 'aberto') && x.dados.nome.trim().length < 3) p.push(`${rotulo}: informe o nome.`);
  };
  checar(e.conjuge, 'Cônjuge');
  checar(e.pai, 'Pai');
  checar(e.mae, 'Mãe');
  e.filhos.forEach((f, i) => checar(f, `Filho(a) ${i + 1}`));
  return p;
}

const ROTULOS: Record<Papel, string> = { conjuge: 'Cônjuge', pai: 'Pai', mae: 'Mãe' };

export function FamiliaEditor({ valor, aoMudar, opcoes, proprioId }: { valor: EstadoFamilia; aoMudar: (v: EstadoFamilia) => void; opcoes: Opcao[] | null; proprioId?: number }) {
  const marcar = (k: Papel | 'filhos', v: Partial<EstadoFamilia>) => aoMudar({ ...valor, ...v, sujo: valor.sujo.includes(k) ? valor.sujo : [...valor.sujo, k] });
  const usados = useMemo(
    () => new Set([valor.conjuge.id, valor.pai.id, valor.mae.id, ...valor.filhos.map((f) => f.id), proprioId].filter(Boolean) as number[]),
    [valor, proprioId],
  );

  return (
    <div className="space-y-3">
      {(['conjuge', 'pai', 'mae'] as Papel[]).map((k) => (
        <LinhaFamiliar
          key={k}
          rotulo={ROTULOS[k]}
          valor={valor[k]}
          legado={valor.legado[k]}
          opcoes={opcoes}
          usados={usados}
          generoFixo={k === 'pai' ? 'M' : k === 'mae' ? 'F' : undefined}
          aoMudar={(x) => marcar(k, { [k]: x })}
        />
      ))}
      <div className="rounded-lg border border-carvao-700 bg-carvao-900/40 p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-medium text-chumbo-200">Filhos</p>
          <Botao tamanho="sm" variante="fantasma" onClick={() => marcar('filhos', { filhos: [...valor.filhos, nova('novo')] })}>
            <Plus className="size-3.5" /> Adicionar filho(a)
          </Botao>
        </div>
        {valor.filhos.length === 0 && <p className="text-xs text-chumbo-500">Nenhum filho informado.</p>}
        <div className="space-y-2">
          {valor.filhos.map((f, i) => (
            <LinhaFamiliar
              key={f.chave}
              rotulo={`Filho(a) ${i + 1}`}
              valor={f}
              opcoes={opcoes}
              usados={usados}
              filho
              aoMudar={(x) => marcar('filhos', { filhos: valor.filhos.map((y) => (y.chave === f.chave ? x : y)) })}
              aoRemover={() => marcar('filhos', { filhos: valor.filhos.filter((y) => y.chave !== f.chave) })}
            />
          ))}
        </div>
        {valor.sujo.includes('filhos') && <p className="mt-2 text-[11px] text-chumbo-500">Remover um filho desta lista desfaz apenas o vínculo — o cadastro dele continua existindo.</p>}
      </div>
    </div>
  );
}

function LinhaFamiliar({
  rotulo, valor, aoMudar, opcoes, usados, legado, generoFixo, filho, aoRemover,
}: {
  rotulo: string;
  valor: EstadoFamiliar;
  aoMudar: (v: EstadoFamiliar) => void;
  opcoes: Opcao[] | null;
  usados: Set<number>;
  legado?: string | null;
  generoFixo?: 'M' | 'F';
  filho?: boolean;
  aoRemover?: () => void;
}) {
  const setDados = (k: keyof DadosFamiliar, v: string) => aoMudar({ ...valor, dados: { ...valor.dados, [k]: v } });
  const disponiveis = (opcoes ?? []).filter((o) => (o.id === valor.id || !usados.has(o.id)) && (!generoFixo || !o.genero || o.genero === generoFixo));
  const grupos: [string, Opcao[]][] = [
    ['No rol', disponiveis.filter((o) => o.noRol)],
    ['Cadastros em aberto', disponiveis.filter((o) => !o.noRol && o.cadastroAberto)],
    ['Sem vínculo / ex-membros', disponiveis.filter((o) => !o.noRol && !o.cadastroAberto)],
  ];

  return (
    <div className={cx('rounded-lg border p-3', valor.modo === 'aberto' ? 'border-dashed border-ouro-600/40 bg-ouro-900/10' : 'border-carvao-700 bg-carvao-900/40')}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="w-24 shrink-0 text-sm font-medium text-chumbo-200">{rotulo}</p>
        <Selecao
          value={valor.modo}
          onChange={(e) => aoMudar({ ...valor, modo: e.target.value as Modo, ...(e.target.value !== 'existente' ? { id: null } : {}) })}
          className="w-60"
        >
          {!filho && <option value="">Não informado</option>}
          <option value="existente">Pessoa já cadastrada</option>
          <option value="novo">Cadastrar junto</option>
          <option value="aberto">Deixar em aberto</option>
        </Selecao>
        {valor.modo === 'existente' && (
          <Selecao value={valor.id ?? ''} onChange={(e) => aoMudar({ ...valor, id: e.target.value ? Number(e.target.value) : null })} className="min-w-56 flex-1">
            <option value="">Escolha…</option>
            {grupos.map(([g, l]) =>
              l.length ? (
                <optgroup key={g} label={g}>
                  {l.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
                </optgroup>
              ) : null,
            )}
          </Selecao>
        )}
        {valor.modo === 'existente' && valor.aberto && <Selo tom="alerta"><CircleDashed className="size-3" /> em aberto</Selo>}
        {aoRemover && (
          <button onClick={aoRemover} className="ml-auto rounded p-1 text-chumbo-500 hover:bg-carvao-700 hover:text-red-300" aria-label="Remover">
            <X className="size-4" />
          </button>
        )}
      </div>
      {!valor.modo && legado && <p className="mt-2 text-[11px] text-chumbo-500">Consta apenas o nome digitado “{legado}”, sem cadastro. Escolha uma opção para vinculá-lo.</p>}
      {valor.modo === 'aberto' && (
        <p className="mt-2 text-[11px] text-ouro-300/70">Registra só o nome (e o que souber). A pessoa fica “em aberto” e pode ser completada depois — no aplicativo ou pelo formulário dela.</p>
      )}
      {(valor.modo === 'novo' || valor.modo === 'aberto') && (
        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 md:grid-cols-4">
          <Campo rotulo="Nome completo" obrigatorio className="col-span-2">
            <Entrada value={valor.dados.nome} onChange={(e) => setDados('nome', e.target.value)} />
          </Campo>
          <Campo rotulo="Nascimento">
            <Entrada type="date" max={hoje()} value={valor.dados.nascimento} onChange={(e) => setDados('nascimento', e.target.value)} />
          </Campo>
          {filho || !generoFixo ? (
            <Campo rotulo="Gênero">
              <Selecao value={valor.dados.genero} onChange={(e) => setDados('genero', e.target.value)}>
                <option value="">—</option>
                <option value="M">Masculino</option>
                <option value="F">Feminino</option>
              </Selecao>
            </Campo>
          ) : <div />}
          {valor.modo === 'novo' && (
            <>
              <Campo rotulo="Telefone"><Entrada value={valor.dados.telefone} onChange={(e) => setDados('telefone', e.target.value)} /></Campo>
              <Campo rotulo="E-mail" className="col-span-2"><Entrada type="email" value={valor.dados.email} onChange={(e) => setDados('email', e.target.value)} /></Campo>
            </>
          )}
        </div>
      )}
    </div>
  );
}
